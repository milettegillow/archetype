import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { anthropic, HAIKU, isBillingError, MODEL } from "@/lib/anthropic";
import {
  cleanFranchise,
  cleanTraitScores,
  readCharacter,
  readMatchResults,
  SCORE_TRAITS_SCHEMA,
  SET_FRANCHISE_SCHEMA,
  type Character,
  type MatchResults,
  type MatchRow,
} from "@/lib/franchise";
import { capitalise, readDerived } from "@/lib/profile";
import { loadProfileContext } from "@/lib/profile-context";
import { validateColourPie } from "@/lib/schemas";
import { compareRows, systemsScore } from "@/lib/scoring";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/tests";
import { checkUsage, logUsage } from "@/lib/usage";

export const maxDuration = 120;

const DAILY_LIMIT = 5;
const MAX_ATTEMPTS = 2;

const FRANCHISE_PROMPT = `You build casts for Archetype, a fun personality tool. Given a series, book or film, choose its best-known main characters, villains included, with men and women equally represented. Place each one by personality and values, never by job, looks or plot role. If the name is ambiguous, pick the best-known work. Give 10 to 14 characters, and report them with the set_franchise tool.`;

const SCORE_PROMPT = `You score fictional characters against one person's six defining traits for Archetype, a fun personality tool. Score each character against each trait on personality only, never surface overlap: 1 for a clear match, 0.5 for a partial one, 0 for none. core_fit is how well their surface and core layers match the user's as a whole. misses calls out a character who looks right but scores low, or one who scores high for the wrong reason. Lines are one sentence each. British English, wry, no em dashes. Call the score_traits tool once with every character scored.`;

const SET_FRANCHISE_TOOL: Anthropic.Tool = {
  name: "set_franchise",
  description: "Record the franchise's canonical name and its main characters.",
  input_schema: SET_FRANCHISE_SCHEMA as unknown as Anthropic.Tool.InputSchema,
};

const SCORE_TRAITS_TOOL: Anthropic.Beta.BetaTool = {
  name: "score_traits",
  description:
    "Record each character's trait scores, core fit and line, and the misses.",
  input_schema:
    SCORE_TRAITS_SCHEMA as unknown as Anthropic.Beta.BetaTool.InputSchema,
  // Sonnet 5.5 rejects a forced tool_choice, so the call is requested with
  // "auto" and strict keeps the arguments schema-valid.
  strict: true,
};

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail(401, "signed_out");

  let input = "";
  try {
    const body = (await request.json()) as { franchise?: unknown };
    input =
      typeof body.franchise === "string"
        ? body.franchise.trim().slice(0, 100)
        : "";
  } catch {
    return fail(400, "failed");
  }
  const inputSlug = slugify(input);
  if (!inputSlug) return fail(400, "failed");

  const { data: profile } = await supabase
    .from("profiles")
    .select("completed_at")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!profile?.completed_at) return fail(403, "incomplete");

  // Step 1: the cast, from the cache if we have it.
  const admin = createAdminClient();
  const { data: cached } = await supabase
    .from("franchise_cache")
    .select("franchise, display_name, characters")
    .or(`franchise.eq.${inputSlug},aliases.cs.{${inputSlug}}`)
    .limit(1)
    .maybeSingle();

  let franchise = cached?.franchise as string | undefined;
  let canonicalName = (cached?.display_name as string | undefined) ?? "";
  let characters: Character[] = Array.isArray(cached?.characters)
    ? cached.characters.map(readCharacter).filter((c): c is Character => !!c)
    : [];

  // Reopening a saved match is free.
  if (franchise) {
    const { data: saved } = await supabase
      .from("matches")
      .select("results")
      .eq("user_id", user.id)
      .eq("franchise", franchise)
      .maybeSingle();
    const results = readMatchResults(saved?.results);
    if (results) return NextResponse.json({ franchise, ...results });
  }

  const usage = await checkUsage(user.id, "match", DAILY_LIMIT);
  if (usage === "error") return fail(500, "failed");
  if (usage === "limit") return fail(429, "limit");

  if (!franchise || characters.length === 0) {
    let response: Anthropic.Message;
    try {
      response = await anthropic.messages.create({
        model: HAIKU,
        max_tokens: 4096,
        system: FRANCHISE_PROMPT,
        tools: [SET_FRANCHISE_TOOL],
        tool_choice: { type: "tool", name: "set_franchise" },
        messages: [{ role: "user", content: `Series, book or film: ${input}` }],
      });
    } catch (err) {
      if (isBillingError(err)) return fail(503, "out_of_steam");
      console.error("match: franchise request failed", err);
      return fail(502, "failed");
    }
    if (response.stop_reason === "refusal") return fail(422, "failed");
    const call = response.content.find(
      (b): b is Anthropic.ToolUseBlock =>
        b.type === "tool_use" && b.name === "set_franchise",
    );
    const cast = cleanFranchise(call?.input);
    if (!cast) return fail(422, "failed");

    franchise = slugify(cast.canonical_name) || inputSlug;
    canonicalName = cast.canonical_name;
    characters = cast.characters;

    // Cache it (service role). If another spelling already cached it, add this alias.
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
      const existingCast = Array.isArray(existing.characters)
        ? existing.characters
            .map(readCharacter)
            .filter((c): c is Character => !!c)
        : [];
      if (existingCast.length) characters = existingCast;
      canonicalName = (existing.display_name as string) || canonicalName;
    } else {
      const { error } = await admin.from("franchise_cache").insert({
        franchise,
        display_name: canonicalName,
        characters,
        aliases,
        generated_at: new Date().toISOString(),
      });
      if (error) console.error("match: franchise cache insert failed", error);
    }
  }

  // Step 2: systems, scored in code.
  const context = await loadProfileContext(supabase, user.id);
  const derived = readDerived(context.rows, context.traits);
  const colourPie = validateColourPie(
    context.rows.find((r) => r.system === "colour_pie")?.value,
  );
  if (
    !colourPie ||
    !derived.element ||
    !derived.house ||
    !derived.traits?.length
  ) {
    return fail(403, "incomplete");
  }
  const userSystems = {
    colours: colourPie.colours,
    element: derived.element,
    house: derived.house,
  };

  // Step 3: traits, scored by Claude.
  const traits = derived.traits;
  const scoreMessage = [
    "This person, in full:",
    context.text,
    "",
    "Their six defining traits, in order:",
    ...traits.map(
      (t, i) =>
        `${i + 1}. ${capitalise(t.name)}: ${t.definition} (evidence: ${t.evidence})`,
    ),
    "",
    `Characters from ${canonicalName}:`,
    ...characters.map((c) => `- ${c.name}: ${c.summary}`),
  ].join("\n");

  let scored: ReturnType<typeof cleanTraitScores> = null;
  let logged = false;
  for (let attempt = 0; attempt < MAX_ATTEMPTS && !scored; attempt++) {
    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await anthropic.beta.messages.create({
        model: MODEL,
        max_tokens: 16000,
        system: SCORE_PROMPT,
        tools: [SCORE_TRAITS_TOOL],
        tool_choice: { type: "auto" },
        messages: [{ role: "user", content: scoreMessage }],
        // If the model declines, the API re-runs the request on a fallback model.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      });
    } catch (err) {
      if (isBillingError(err)) return fail(503, "out_of_steam");
      console.error("match: scoring request failed", err);
      return fail(502, "failed");
    }
    if (!logged) {
      await logUsage(user.id, "match");
      logged = true;
    }
    if (response.stop_reason === "refusal") break;
    const call = response.content.find(
      (b): b is Anthropic.Beta.BetaToolUseBlock =>
        b.type === "tool_use" && b.name === "score_traits",
    );
    scored = cleanTraitScores(call?.input, characters);
  }
  if (!scored) return fail(422, "failed");

  const rows: MatchRow[] = characters
    .map((c) => {
      const s = scored.scores.get(c.name.toLowerCase())!;
      const systems = systemsScore(userSystems, c);
      const traitsTotal = s.trait_scores.reduce((a, b) => a + b, 0);
      return {
        name: c.name,
        colours: c.colours,
        element: c.element,
        house: c.house,
        systems,
        trait_scores: s.trait_scores,
        traits: traitsTotal,
        core_fit: s.core_fit,
        total: systems + traitsTotal,
        line: s.line,
      };
    })
    .sort(compareRows);

  const results: MatchResults = {
    canonical_name: canonicalName,
    rows,
    misses: scored.misses,
  };
  const { error } = await supabase
    .from("matches")
    .upsert(
      {
        user_id: user.id,
        franchise,
        results,
        created_at: new Date().toISOString(),
      },
      { onConflict: "user_id,franchise" },
    );
  if (error) {
    console.error("match: save failed", error);
    return fail(500, "failed");
  }

  return NextResponse.json({ franchise, ...results });
}
