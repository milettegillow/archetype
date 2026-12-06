import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { anthropic, HAIKU, isBillingError } from "@/lib/anthropic";
import {
  cleanFranchise,
  readCharacter,
  SET_FRANCHISE_SCHEMA,
  type Character,
} from "@/lib/franchise";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;
type Admin = ReturnType<typeof createAdminClient>;

export type CachedFranchise = {
  franchise: string;
  canonicalName: string;
  characters: Character[];
};

export type Generated =
  | { ok: true; canonical_name: string; characters: Character[] }
  | { ok: false; reason: "steam" | "failed" };

const SET_FRANCHISE_TOOL: Anthropic.Tool = {
  name: "set_franchise",
  description: "Record the franchise's canonical name and its main characters.",
  input_schema: SET_FRANCHISE_SCHEMA as unknown as Anthropic.Tool.InputSchema,
};

function franchisePrompt(count: string) {
  return `You build casts for Archetype, a fun personality tool. Given a series, book or film, choose its best-known main characters, villains included, with men and women equally represented. Place each one by personality and values, never by job, looks or plot role. If the name is ambiguous, pick the best-known work. Give ${count} characters, and report them with the set_franchise tool.`;
}

export function readCharacters(x: unknown): Character[] {
  return Array.isArray(x)
    ? x.map(readCharacter).filter((c): c is Character => !!c)
    : [];
}

/** Asks Haiku for a franchise's cast. `exact` asks for that many and keeps that many. */
export async function generateFranchise(
  input: string,
  size: { exact: number } | { min: number; max: number },
): Promise<Generated> {
  const exact = "exact" in size;
  let response: Anthropic.Message;
  try {
    response = await anthropic.messages.create({
      model: HAIKU,
      max_tokens: 4096,
      system: franchisePrompt(
        exact ? `exactly ${size.exact}` : `${size.min} to ${size.max}`,
      ),
      tools: [SET_FRANCHISE_TOOL],
      tool_choice: { type: "tool", name: "set_franchise" },
      messages: [{ role: "user", content: `Series, book or film: ${input}` }],
    });
  } catch (err) {
    if (isBillingError(err)) return { ok: false, reason: "steam" };
    console.error("franchise: generation failed", err);
    return { ok: false, reason: "failed" };
  }
  if (response.stop_reason === "refusal")
    return { ok: false, reason: "failed" };
  const call = response.content.find(
    (b): b is Anthropic.ToolUseBlock =>
      b.type === "tool_use" && b.name === "set_franchise",
  );
  const cast = cleanFranchise(call?.input);
  if (!cast) return { ok: false, reason: "failed" };
  return {
    ok: true,
    canonical_name: cast.canonical_name,
    characters: exact ? cast.characters.slice(0, size.exact) : cast.characters,
  };
}

/** Finds cached franchises by slug or alias. Keyed by each slug asked for. */
export async function findCached(
  supabase: Supabase,
  slugs: string[],
): Promise<Map<string, CachedFranchise>> {
  const list = slugs.join(",");
  const { data } = await supabase
    .from("franchise_cache")
    .select("franchise, display_name, aliases, characters")
    .or(`franchise.in.(${list}),aliases.ov.{${list}}`);
  const found = new Map<string, CachedFranchise>();
  for (const row of data ?? []) {
    const aliases = Array.isArray(row.aliases) ? (row.aliases as string[]) : [];
    const characters = readCharacters(row.characters);
    if (!characters.length) continue;
    for (const slug of slugs) {
      if (found.has(slug)) continue;
      if (row.franchise === slug || aliases.includes(slug)) {
        found.set(slug, {
          franchise: row.franchise as string,
          canonicalName:
            (row.display_name as string | null) ?? (row.franchise as string),
          characters,
        });
      }
    }
  }
  return found;
}

/**
 * Caches a newly generated cast (service role). If the franchise is already
 * cached under another spelling, adds this one as an alias and keeps the
 * cached cast.
 */
export async function cacheFranchise(
  admin: Admin,
  inputSlug: string,
  franchise: string,
  canonicalName: string,
  characters: Character[],
): Promise<CachedFranchise> {
  const { data: existing } = await admin
    .from("franchise_cache")
    .select("aliases, characters, display_name")
    .eq("franchise", franchise)
    .maybeSingle();
  const aliases = [
    ...new Set([
      ...((existing?.aliases as string[]) ?? []),
      inputSlug,
      franchise,
    ]),
  ];
  if (existing) {
    await admin
      .from("franchise_cache")
      .update({ aliases })
      .eq("franchise", franchise);
    const existingCast = readCharacters(existing.characters);
    return {
      franchise,
      canonicalName: (existing.display_name as string) || canonicalName,
      characters: existingCast.length ? existingCast : characters,
    };
  }
  const { error } = await admin.from("franchise_cache").insert({
    franchise,
    display_name: canonicalName,
    characters,
    aliases,
    generated_at: new Date().toISOString(),
  });
  if (error) console.error("franchise: cache insert failed", error);
  return { franchise, canonicalName, characters };
}
