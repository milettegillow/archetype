import { NextResponse } from "next/server";
import { ALL_CHARACTERS, FRANCHISES } from "@/data/franchises";
import { checkCompletion } from "@/lib/completion";
import type { CastResults, CastRow } from "@/lib/franchise";
import { CAST_KEY } from "@/lib/franchises";
import {
  buildRow,
  loadMatchInputs,
  personBlock,
  scoreTraits,
} from "@/lib/match-score";
import { compareRows } from "@/lib/scoring";
import { createClient } from "@/lib/supabase/server";
import { checkUsage } from "@/lib/usage";

export const maxDuration = 300;

const DAILY_LIMIT = 2;

const CAST_PROMPT = `You score fictional characters against one person's six defining traits for Archetype, a fun personality tool. The characters come from several franchises. Score each character against each trait on personality only, never surface overlap: 1 for a clear match, 0.5 for a partial one, 0 for none. core_fit is how well their surface and core layers match the user's as a whole. Each line is one sentence of at most 12 words. misses picks 3 or 4 characters from across the whole set who look right but score low, or score high for the wrong reason. British English, wry, no em dashes. Call the score_traits tool once with every character scored, using each name exactly as given.`;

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

  // Every character is written into the repo, so the only call is the
  // scoring: one Sonnet call across all of them.
  const scoring = await scoreTraits({
    userId: user.id,
    kind: "cast",
    system: CAST_PROMPT,
    message: [
      personBlock(inputs),
      "",
      ...FRANCHISES.flatMap((f) => [
        `Characters from ${f.name}:`,
        ...f.characters.map((c) => `- ${c.name}: ${c.summary}`),
        "",
      ]),
    ].join("\n"),
    characters: ALL_CHARACTERS,
    maxMisses: 4,
    maxTokens: 32000,
  });
  if (!scoring.ok)
    return scoring.reason === "steam"
      ? fail(503, "out_of_steam")
      : fail(422, "failed");

  const rows: CastRow[] = ALL_CHARACTERS.map((c) => ({
    ...buildRow(c, scoring.scored, inputs.userSystems),
    franchise: c.franchise,
  })).sort(compareRows);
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
