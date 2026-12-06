import { NextResponse } from "next/server";
import { checkCompletion } from "@/lib/completion";
import type { CastResults, CastRow, Character } from "@/lib/franchise";
import {
  cacheFranchise,
  findCached,
  generateFranchise,
  type CachedFranchise,
} from "@/lib/franchise-cache";
import { CAST_FRANCHISES, CAST_KEY, CAST_SIZE } from "@/lib/franchises";
import {
  buildRow,
  loadMatchInputs,
  personBlock,
  scoreTraits,
} from "@/lib/match-score";
import { compareRows } from "@/lib/scoring";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/tests";
import { checkUsage } from "@/lib/usage";

export const maxDuration = 300;

const DAILY_LIMIT = 2;

const CAST_PROMPT = `You score fictional characters against one person's six defining traits for Archetype, a fun personality tool. The characters come from several franchises. Score each character against each trait on personality only, never surface overlap: 1 for a clear match, 0.5 for a partial one, 0 for none. core_fit is how well their surface and core layers match the user's as a whole. Each line is one sentence of at most 14 words. misses picks 3 or 4 characters from across the whole set who look right but score low, or score high for the wrong reason. British English, wry, no em dashes. Call the score_traits tool once with every character scored, using each name exactly as given.`;

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail(401, "signed_out");

  if (!(await checkCompletion(supabase, user.id)).complete)
    return fail(403, "incomplete");

  const inputs = await loadMatchInputs(supabase, user.id);
  if (!inputs) return fail(403, "incomplete");

  const usage = await checkUsage(user.id, "cast", DAILY_LIMIT);
  if (usage === "error") return fail(500, "failed");
  if (usage === "limit") return fail(429, "limit");

  // Step 1: every franchise's cast. Missing ones are generated once, in
  // parallel, and cached for everyone.
  const slugs = CAST_FRANCHISES.map(slugify);
  const cached = await findCached(supabase, slugs);
  const admin = createAdminClient();
  const generated = await Promise.all(
    CAST_FRANCHISES.map(async (name, i) => {
      const slug = slugs[i];
      const hit = cached.get(slug);
      if (hit) return { ok: true as const, cast: hit };
      const made = await generateFranchise(name, { exact: CAST_SIZE });
      if (!made.ok) return made;
      const cast = await cacheFranchise(
        admin,
        slug,
        slugify(made.canonical_name) || slug,
        made.canonical_name,
        made.characters,
      );
      return { ok: true as const, cast };
    }),
  );
  const failed = generated.find((g) => !g.ok);
  if (failed && !failed.ok)
    return failed.reason === "steam"
      ? fail(503, "out_of_steam")
      : fail(502, "failed");
  // Two names can resolve to one cached franchise; keep it once.
  const casts = (
    generated.flatMap((g) => (g.ok ? [g.cast] : [])) as CachedFranchise[]
  ).filter(
    (f, i, list) => list.findIndex((g) => g.franchise === f.franchise) === i,
  );

  // Step 2: one list of characters. A name used in two franchises gets the
  // franchise added, so every name is unique.
  const all = casts.flatMap((f) =>
    f.characters
      .slice(0, CAST_SIZE)
      .map((c) => ({ franchise: f.canonicalName, character: c })),
  );
  const counts = new Map<string, number>();
  for (const { character } of all) {
    const key = character.name.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const entries = all.map(({ franchise, character }) => ({
    franchise,
    character:
      (counts.get(character.name.toLowerCase()) ?? 0) > 1
        ? { ...character, name: `${character.name} (${franchise})` }
        : character,
  }));
  const characters: Character[] = entries.map((e) => e.character);

  // Step 3: traits, scored by Claude in one call across every franchise.
  const scoring = await scoreTraits({
    userId: user.id,
    kind: "cast",
    system: CAST_PROMPT,
    message: [
      personBlock(inputs),
      "",
      ...casts.flatMap((f) => [
        `Characters from ${f.canonicalName}:`,
        ...entries
          .filter((e) => e.franchise === f.canonicalName)
          .map((e) => `- ${e.character.name}: ${e.character.summary}`),
        "",
      ]),
    ].join("\n"),
    characters,
    maxMisses: 4,
    maxTokens: 32000,
  });
  if (!scoring.ok)
    return scoring.reason === "steam"
      ? fail(503, "out_of_steam")
      : fail(422, "failed");

  const rows: CastRow[] = entries
    .map((e) => ({
      ...buildRow(e.character, scoring.scored, inputs.userSystems),
      franchise: e.franchise,
    }))
    .sort(compareRows);

  const results: CastResults = { rows, misses: scoring.scored.misses };
  const { error } = await supabase.from("matches").upsert(
    {
      user_id: user.id,
      franchise: CAST_KEY,
      results,
      created_at: new Date().toISOString(),
    },
    { onConflict: "user_id,franchise" },
  );
  if (error) {
    console.error("cast: save failed", error);
    return fail(500, "failed");
  }

  return NextResponse.json(results);
}
