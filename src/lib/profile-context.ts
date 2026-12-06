import "server-only";
import { BIG_FIVE_TRAITS, readBigFive } from "@/lib/bigFive";
import { COLOUR_NAMES, COLOURS } from "@/lib/colour-pie-bank";
import { alignmentLabel, capitalise, type Trait } from "@/lib/profile";
import { validateColourPie } from "@/lib/schemas";
import { describeScores } from "@/lib/test-scores";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type ResultRow = {
  system: string;
  value: unknown;
  source: string | null;
  reasoning: string | null;
  updated_at: string | null;
};

const LABELS: Record<string, string> = {
  house: "House",
  element: "Element",
  alignment: "Alignment",
  temperament: "Temperament",
  animal: "Spirit animal",
  dog: "Spirit dog",
  creature: "Spirit creature",
  mbti: "MBTI",
  enneagram: "Enneagram",
  disc: "DISC",
  anatomy_of_love: "Anatomy of Love",
};

const ORDER = [
  "big_five",
  "colour_pie",
  "mbti",
  "enneagram",
  "disc",
  "anatomy_of_love",
  "house",
  "element",
  "alignment",
  "temperament",
  "animal",
  "dog",
  "creature",
];

function obj(x: unknown): Record<string, unknown> {
  return x && typeof x === "object" && !Array.isArray(x)
    ? (x as Record<string, unknown>)
    : {};
}

function describe(row: ResultRow): string | null {
  const v = obj(row.value);
  const why = row.reasoning ? `\n  Reason given: ${row.reasoning}` : "";

  switch (row.system) {
    case "big_five": {
      const b = readBigFive(row.value);
      if (!b) return null;
      return `Big Five, as percentages: ${BIG_FIVE_TRAITS.map(({ key, label }) => `${label} ${b[key]}`).join(", ")}`;
    }
    case "colour_pie": {
      const c = validateColourPie(row.value);
      if (!c) return null;
      const reasons = c.reasons
        .map((r) => `\n  ${COLOUR_NAMES[r.colour]}: ${r.line}`)
        .join("");
      const strengths = c.strengths
        ? `\n  Strengths out of 100: ${COLOURS.map((x) => `${COLOUR_NAMES[x]} ${c.strengths?.[x]}`).join(", ")}`
        : "";
      return `Colour pie: ${c.colours.map((x) => COLOUR_NAMES[x]).join(", ")}. ${c.summary}${reasons}${strengths}`;
    }
    case "house":
    case "element":
    case "temperament":
      if (typeof v.primary !== "string") return null;
      return `${LABELS[row.system]}: ${capitalise(v.primary)}, ${String(v.secondary ?? "")} second${why}`;
    case "alignment":
      if (typeof v.order !== "string" || typeof v.moral !== "string")
        return null;
      return `Alignment: ${alignmentLabel(v as Parameters<typeof alignmentLabel>[0])}${why}`;
    case "animal":
    case "creature":
      return typeof v.name === "string"
        ? `${LABELS[row.system]}: ${v.name}${why}`
        : null;
    case "dog":
      return typeof v.breed === "string"
        ? `Spirit dog: ${v.breed}${why}`
        : null;
    case "mbti":
    case "enneagram":
    case "disc":
    case "anatomy_of_love":
      return describeScores(row.system, row.value);
    default: {
      if (row.system.startsWith("other:")) {
        return `${String(v.name ?? row.system.slice(6))}: ${String(v.result ?? "")}`;
      }
      const label = LABELS[row.system];
      if (!label) return null;
      const details = v.details
        ? ` (details: ${JSON.stringify(v.details)})`
        : "";
      return `${label}: ${String(v.result ?? "")}${details}`;
    }
  }
}

/**
 * Loads everything Claude should see about a user and formats it as one block.
 * Pass `exclude` to leave out systems, e.g. the result being re-derived.
 */
export async function loadProfileContext(
  supabase: Supabase,
  userId: string,
  {
    exclude = [],
    includeTraits = true,
  }: { exclude?: string[]; includeTraits?: boolean } = {},
) {
  const [{ data: rows }, { data: traitsRow }] = await Promise.all([
    supabase
      .from("system_results")
      .select("system, value, source, reasoning, updated_at")
      .eq("user_id", userId),
    supabase
      .from("traits")
      .select("traits")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  const all = (rows ?? []) as ResultRow[];
  const shown = all
    .filter((r) => !exclude.includes(r.system) && r.system !== "llm_import")
    .sort((a, b) => {
      const ia = ORDER.indexOf(a.system);
      const ib = ORDER.indexOf(b.system);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });

  const lines = shown.map(describe).filter((l): l is string => !!l);

  const traits = Array.isArray(traitsRow?.traits)
    ? (traitsRow.traits as Trait[])
    : [];
  if (includeTraits && traits.length && !exclude.includes("traits")) {
    lines.push(
      "Six defining traits:" +
        traits
          .map(
            (t) => `\n  ${t.name}: ${t.definition} (evidence: ${t.evidence})`,
          )
          .join(""),
    );
  }

  const llm = all.find((r) => r.system === "llm_import");
  const llmText =
    typeof obj(llm?.value).text === "string"
      ? (obj(llm?.value).text as string)
      : "";
  if (llmText && !exclude.includes("llm_import")) {
    lines.push(
      `An AI assistant's guess, based on past conversations. Weigh it below test data.\n"""\n${llmText}\n"""`,
    );
  }

  return {
    text: lines.length ? lines.join("\n\n") : "No results yet.",
    rows: all,
    traits,
  };
}
