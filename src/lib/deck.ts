import { BIG_FIVE_TRAITS, readBigFive } from "@/lib/bigFive";
import type { Colour } from "@/lib/colour-pie-bank";
import { resultLabel, secondaryLabel } from "@/lib/display";
import { readCastResults, readMatchResults } from "@/lib/franchise";
import {
  collectOtherResults,
  OTHER_TESTS,
  summariseResult,
} from "@/lib/otherTests";
import { capitalise, readDerived, type Trait } from "@/lib/profile";
import { validateColourPie, type ArguableSystem } from "@/lib/schemas";

export const SHORT_VERSION_MAX_WORDS = 90;

type Row = {
  system: string;
  value: unknown;
  reasoning?: string | null;
  updated_at?: string | null;
};

/** True when the short version is missing a date or older than any result. */
export function isShortVersionStale(
  at: string | null | undefined,
  rows: Row[],
) {
  if (!at) return true;
  const saved = Date.parse(at);
  return rows.some((r) => r.updated_at && Date.parse(r.updated_at) > saved);
}

export type DeckResult = {
  system: ArguableSystem;
  /** The stored value, for drawing the result tile. */
  value: unknown;
  title: string;
  result: string;
  secondary: string | null;
  line: string | null;
};

export type DeckCharacter = {
  franchise: string;
  name: string;
  colours: Colour[];
  total: number;
};

export type DeckData = {
  name: string;
  headline: string | null;
  bigFive: { label: string; value: number }[] | null;
  otherTests: { name: string; result: string }[];
  colourPie: {
    colours: Colour[];
    label: string;
    reasons: { colour: Colour; line: string }[];
    strengths?: Record<Colour, number>;
  } | null;
  singles: DeckResult[];
  traits: Trait[];
  spirits: DeckResult[];
  characters: DeckCharacter[];
  shortVersion: string | null;
  shortVersionStale: boolean;
};

function otherTestRows(rows: Row[]) {
  const known = collectOtherResults(rows).known;
  const list: { name: string; result: string }[] = OTHER_TESTS.flatMap(
    ({ system, name }) =>
      known[system] ? [{ name, result: known[system] }] : [],
  );
  for (const row of rows) {
    if (!row.system.startsWith("other:")) continue;
    const v = row.value as Record<string, unknown> | null;
    const name =
      typeof v?.name === "string" && v.name.trim()
        ? v.name.trim()
        : row.system.slice(6);
    const result = summariseResult(
      typeof v?.result === "string" ? v.result : null,
    );
    if (name && result) list.push({ name, result });
  }
  return list;
}

export function buildDeck({
  displayName,
  email,
  rows,
  traits,
  matches,
  cast,
  shortVersion,
  shortVersionAt,
}: {
  displayName: string | null;
  email: string | null;
  rows: Row[];
  traits: unknown;
  matches: unknown[];
  /** The saved cast's results, if any. */
  cast?: unknown;
  shortVersion: string | null;
  shortVersionAt: string | null;
}): DeckData {
  const by = new Map(rows.map((r) => [r.system, r]));
  const derived = readDerived(rows, traits);

  const bigFiveValue = readBigFive(by.get("big_five")?.value);
  const pie = validateColourPie(by.get("colour_pie")?.value);

  const result = (system: ArguableSystem, title: string): DeckResult[] => {
    const row = by.get(system);
    if (!row) return [];
    const label = resultLabel(system, row.value);
    if (!label) return [];
    return [
      {
        system,
        value: row.value,
        title,
        result: label,
        secondary: secondaryLabel(system, row.value),
        line: row.reasoning ?? null,
      },
    ];
  };

  // The cast's top six when there is one; otherwise each franchise's best.
  const castResults = readCastResults(cast);
  const characters: DeckCharacter[] = castResults
    ? castResults.rows.slice(0, 6).map((r) => ({
        franchise: r.franchise,
        name: r.name,
        colours: r.colours,
        total: r.total,
      }))
    : matches
        .map(readMatchResults)
        .flatMap((m) => {
          const top = m?.rows[0];
          return m && top
            ? [
                {
                  franchise: m.canonical_name,
                  name: top.name,
                  colours: top.colours,
                  total: top.total,
                },
              ]
            : [];
        })
        .slice(0, 6);

  return {
    name: displayName?.trim() || email?.split("@")[0] || "You",
    headline: pie?.summary ?? null,
    bigFive: bigFiveValue
      ? BIG_FIVE_TRAITS.map(({ key, label }) => ({
          label,
          value: bigFiveValue[key],
        }))
      : null,
    otherTests: otherTestRows(rows),
    colourPie: pie
      ? {
          colours: pie.colours,
          label: resultLabel("colour_pie", pie),
          reasons: pie.reasons,
          ...(pie.strengths ? { strengths: pie.strengths } : {}),
        }
      : null,
    singles: [
      ...result("house", "House"),
      ...result("element", "Element"),
      ...result("alignment", "Alignment"),
      ...result("temperament", "Temperament"),
    ],
    traits: (derived.traits ?? []).map((t) => ({
      ...t,
      name: capitalise(t.name),
    })),
    spirits: [
      ...result("animal", "Animal"),
      ...result("dog", "Dog"),
      ...result("creature", "Creature"),
    ],
    characters,
    shortVersion,
    shortVersionStale:
      !shortVersion || isShortVersionStale(shortVersionAt, rows),
  };
}
