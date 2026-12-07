import { NextResponse } from "next/server";
import { checkCompletion } from "@/lib/completion";
import {
  castSlice,
  readCastResults,
  readMatchResults,
  type Character,
  type MatchResults,
  type MatchRow,
} from "@/lib/franchise";
import {
  cacheFranchise,
  findCached,
  generateFranchise,
} from "@/lib/franchise-cache";
import { CAST_KEY } from "@/lib/franchises";
import { findFranchise } from "@/data/franchises";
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

export const maxDuration = 120;

const DAILY_LIMIT = 5;

const SCORE_PROMPT = `You score fictional characters against one person's six defining traits for Archetype, a fun personality tool. Score each character against each trait on personality only, never surface overlap: 1 for a clear match, 0.5 for a partial one, 0 for none. core_fit is how well their surface and core layers match the user's as a whole. misses calls out 2 or 3 characters who look right but score low, or score high for the wrong reason. Lines are one sentence each. British English, wry, no em dashes. Call the score_traits tool once with every character scored.`;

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

  if (!(await checkCompletion(supabase, user.id)).complete)
    return fail(403, "incomplete");

  // Step 1: the characters. Franchises written into the repo come from
  // there, and a saved cast already holds their results, free.
  const known = findFranchise(inputSlug);
  if (known) {
    const { data: castRow } = await supabase
      .from("matches")
      .select("results")
      .eq("user_id", user.id)
      .eq("franchise", CAST_KEY)
      .maybeSingle();
    const cast = readCastResults(castRow?.results);
    const slice = cast ? castSlice(cast, known.name) : null;
    if (slice) return NextResponse.json({ franchise: known.slug, ...slice });
  }

  // Otherwise from the cache, if it's been generated before.
  const cached = known
    ? undefined
    : (await findCached(supabase, [inputSlug])).get(inputSlug);
  let franchise = known?.slug ?? cached?.franchise;
  let canonicalName = known?.name ?? cached?.canonicalName ?? "";
  let characters: Character[] = known?.characters ?? cached?.characters ?? [];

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
    const cast = await generateFranchise(input, { min: 10, max: 14 });
    if (!cast.ok)
      return cast.reason === "steam"
        ? fail(503, "out_of_steam")
        : fail(422, "failed");
    const saved = await cacheFranchise(
      createAdminClient(),
      inputSlug,
      slugify(cast.canonical_name) || inputSlug,
      cast.canonical_name,
      cast.characters,
    );
    franchise = saved.franchise;
    canonicalName = saved.canonicalName;
    characters = saved.characters;
  }

  // Step 2: systems are scored in code, traits by Claude.
  const inputs = await loadMatchInputs(supabase, user.id);
  if (!inputs) return fail(403, "incomplete");
  const scoring = await scoreTraits({
    userId: user.id,
    kind: "match",
    system: SCORE_PROMPT,
    message: [
      personBlock(inputs),
      "",
      `Characters from ${canonicalName}:`,
      ...characters.map((c) => `- ${c.name}: ${c.summary}`),
    ].join("\n"),
    characters,
  });
  if (!scoring.ok)
    return scoring.reason === "steam"
      ? fail(503, "out_of_steam")
      : fail(422, "failed");

  const rows: MatchRow[] = characters
    .map((c) => buildRow(c, scoring.scored, inputs.userSystems))
    .sort(compareRows);

  const results: MatchResults = {
    canonical_name: canonicalName,
    rows,
    misses: scoring.scored.misses,
  };
  const { error } = await supabase.from("matches").upsert(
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
