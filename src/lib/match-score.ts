import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { anthropic, isBillingError, MODEL } from "@/lib/anthropic";
import {
  cleanTraitScores,
  SCORE_TRAITS_SCHEMA,
  type Character,
  type MatchRow,
} from "@/lib/franchise";
import { capitalise, readDerived, type Trait } from "@/lib/profile";
import { loadProfileContext } from "@/lib/profile-context";
import { validateColourPie } from "@/lib/schemas";
import { systemsScore } from "@/lib/scoring";
import type { createClient } from "@/lib/supabase/server";
import { logUsage, type UsageKind } from "@/lib/usage";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const MAX_ATTEMPTS = 2;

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

export type MatchInputs = {
  context: string;
  traits: Trait[];
  userSystems: Parameters<typeof systemsScore>[0];
};

/** What the person brings to a match. Null until their profile is complete. */
export async function loadMatchInputs(
  supabase: Supabase,
  userId: string,
): Promise<MatchInputs | null> {
  const context = await loadProfileContext(supabase, userId);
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
    return null;
  }
  return {
    context: context.text,
    traits: derived.traits,
    userSystems: {
      colours: colourPie.colours,
      element: derived.element,
      house: derived.house,
    },
  };
}

/** The person, in full, then their six traits in order. */
export function personBlock({ context, traits }: MatchInputs) {
  return [
    "This person, in full:",
    context,
    "",
    "Their six defining traits, in order:",
    ...traits.map(
      (t, i) =>
        `${i + 1}. ${capitalise(t.name)}: ${t.definition} (evidence: ${t.evidence})`,
    ),
  ].join("\n");
}

export type Scored = NonNullable<ReturnType<typeof cleanTraitScores>>;

/**
 * Asks Sonnet to score every character against the six traits. Streams, as
 * a full cast makes for a long answer. Logs usage once, on the first answer.
 */
export async function scoreTraits({
  userId,
  kind,
  system,
  message,
  characters,
  maxMisses = 3,
  maxTokens = 16000,
}: {
  userId: string;
  kind: UsageKind;
  system: string;
  message: string;
  characters: Character[];
  maxMisses?: number;
  maxTokens?: number;
}): Promise<
  { ok: true; scored: Scored } | { ok: false; reason: "steam" | "failed" }
> {
  let logged = false;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await anthropic.beta.messages
        .stream({
          model: MODEL,
          max_tokens: maxTokens,
          system,
          tools: [SCORE_TRAITS_TOOL],
          tool_choice: { type: "auto" },
          messages: [{ role: "user", content: message }],
          // If the model declines, the API re-runs the request on a fallback model.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
        })
        .finalMessage();
    } catch (err) {
      if (isBillingError(err)) return { ok: false, reason: "steam" };
      console.error(`${kind}: scoring request failed`, err);
      return { ok: false, reason: "failed" };
    }
    if (!logged) {
      await logUsage(userId, kind);
      logged = true;
    }
    if (response.stop_reason === "refusal") break;
    const call = response.content.find(
      (b): b is Anthropic.Beta.BetaToolUseBlock =>
        b.type === "tool_use" && b.name === "score_traits",
    );
    const scored = cleanTraitScores(call?.input, characters, maxMisses);
    if (scored) return { ok: true, scored };
  }
  return { ok: false, reason: "failed" };
}

/** One row per character: systems scored in code, traits by Claude. Unsorted. */
export function buildRow(
  c: Character,
  scored: Scored,
  userSystems: MatchInputs["userSystems"],
): MatchRow {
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
}
