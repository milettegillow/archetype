import { COLOURS, type Colour } from "@/lib/colour-pie-bank";
import { ELEMENTS, HOUSES } from "@/lib/profile-options";
import { elementSchema, houseSchema, oneOf, text } from "@/lib/schemas";
import { snapTraitScore, type RankedPair } from "@/lib/scoring";

export type Character = {
  name: string;
  colours: Colour[];
  element: RankedPair;
  house: RankedPair;
  summary: string;
};

export type MatchRow = {
  name: string;
  colours: Colour[];
  element: RankedPair;
  house: RankedPair;
  systems: number;
  trait_scores: number[];
  traits: number;
  core_fit: number;
  total: number;
  line: string;
};

export type MatchResults = {
  canonical_name: string;
  rows: MatchRow[];
  misses: { name: string; note: string }[];
};

/** A row in the cross-franchise cast: a match row with its franchise. */
export type CastRow = MatchRow & { franchise: string };

export type CastResults = {
  rows: CastRow[];
  misses: { name: string; note: string }[];
};

/* set_franchise (Haiku, forced) -------------------------------------------- */

export const SET_FRANCHISE_SCHEMA = {
  type: "object",
  properties: {
    canonical_name: {
      type: "string",
      description: "The franchise's usual name.",
    },
    characters: {
      type: "array",
      description: "As many characters as asked for.",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          colours: {
            type: "array",
            description: "1 to 3 colour pie colours, strongest first.",
            items: { type: "string", enum: COLOURS },
          },
          element: elementSchema,
          house: houseSchema,
          summary: {
            type: "string",
            description: "One line about their personality.",
          },
        },
        required: ["name", "colours", "element", "house", "summary"],
        additionalProperties: false,
      },
    },
  },
  required: ["canonical_name", "characters"],
  additionalProperties: false,
} as const;

function obj(x: unknown): Record<string, unknown> | null {
  return x && typeof x === "object" && !Array.isArray(x)
    ? (x as Record<string, unknown>)
    : null;
}

function rankedPair<T extends string>(
  options: readonly T[],
  x: unknown,
): RankedPair<T> | null {
  const o = obj(x);
  const primary = oneOf(options, o?.primary);
  const secondary = oneOf(options, o?.secondary);
  return primary && secondary && primary !== secondary
    ? { primary, secondary }
    : null;
}

export function readCharacter(x: unknown): Character | null {
  const o = obj(x);
  const name = text(o?.name, 80);
  const summary = text(o?.summary, 300);
  const rawColours = Array.isArray(o?.colours) ? o.colours : [];
  const colours = [
    ...new Set(
      rawColours.map((c) => oneOf(COLOURS, c)).filter((c): c is Colour => !!c),
    ),
  ];
  const element = rankedPair(ELEMENTS, o?.element);
  const house = rankedPair(HOUSES, o?.house);
  if (
    !name ||
    !summary ||
    colours.length < 1 ||
    colours.length > 3 ||
    !element ||
    !house
  )
    return null;
  return { name, colours, element, house, summary };
}

export function cleanFranchise(
  input: unknown,
): { canonical_name: string; characters: Character[] } | null {
  const o = obj(input);
  const canonical_name = text(o?.canonical_name, 100);
  const raw = Array.isArray(o?.characters) ? o.characters : [];
  const characters = raw.map(readCharacter).filter((c): c is Character => !!c);
  const unique = characters.filter(
    (c, i) =>
      characters.findIndex(
        (d) => d.name.toLowerCase() === c.name.toLowerCase(),
      ) === i,
  );
  if (!canonical_name || unique.length < 8) return null;
  return { canonical_name, characters: unique.slice(0, 14) };
}

/* score_traits (Sonnet) ---------------------------------------------------- */

export const SCORE_TRAITS_SCHEMA = {
  type: "object",
  properties: {
    scores: {
      type: "array",
      description: "One entry per character.",
      items: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: "The character's name, exactly as given.",
          },
          traits: {
            type: "array",
            description:
              "Exactly 6 numbers, each 0, 0.5 or 1, in the user's trait order.",
            items: { type: "number" },
          },
          core_fit: { type: "number", description: "From 0 to 1." },
          line: { type: "string", description: "One line on why." },
        },
        required: ["name", "traits", "core_fit", "line"],
        additionalProperties: false,
      },
    },
    misses: {
      type: "array",
      description: "Characters the scores get wrong, as many as asked for.",
      items: {
        type: "object",
        properties: { name: { type: "string" }, note: { type: "string" } },
        required: ["name", "note"],
        additionalProperties: false,
      },
    },
  },
  required: ["scores", "misses"],
  additionalProperties: false,
} as const;

export type TraitScore = {
  trait_scores: number[];
  core_fit: number;
  line: string;
};

/** Checks score_traits input. Every character must be scored. */
export function cleanTraitScores(
  input: unknown,
  characters: Character[],
  maxMisses = 3,
): { scores: Map<string, TraitScore>; misses: MatchResults["misses"] } | null {
  const o = obj(input);
  const raw = Array.isArray(o?.scores) ? o.scores : [];
  const scores = new Map<string, TraitScore>();

  for (const r of raw) {
    const rr = obj(r);
    const name = text(rr?.name, 80)?.toLowerCase();
    const traits = Array.isArray(rr?.traits) ? rr.traits : [];
    const line = text(rr?.line, 300);
    if (!name || traits.length !== 6 || !line) continue;
    const coreFit =
      typeof rr?.core_fit === "number"
        ? Math.min(1, Math.max(0, rr.core_fit))
        : 0;
    scores.set(name, {
      trait_scores: traits.map(snapTraitScore),
      core_fit: coreFit,
      line,
    });
  }
  if (!characters.every((c) => scores.has(c.name.toLowerCase()))) return null;

  const misses = (Array.isArray(o?.misses) ? o.misses : [])
    .map((m) => {
      const mm = obj(m);
      const name = text(mm?.name, 80);
      const note = text(mm?.note, 400);
      return name && note ? { name, note } : null;
    })
    .filter((m): m is { name: string; note: string } => !!m)
    .slice(0, maxMisses);

  return { scores, misses };
}

export function readMatchResults(x: unknown): MatchResults | null {
  const o = obj(x);
  const canonical_name = text(o?.canonical_name, 100);
  if (!canonical_name || !Array.isArray(o?.rows)) return null;
  return {
    canonical_name,
    rows: o.rows as MatchRow[],
    misses: Array.isArray(o?.misses)
      ? (o.misses as MatchResults["misses"])
      : [],
  };
}

export function readCastResults(x: unknown): CastResults | null {
  const o = obj(x);
  if (!o || !Array.isArray(o.rows) || !o.rows.length) return null;
  const rows = (o.rows as CastRow[]).filter(
    (r) => r && typeof r.name === "string" && typeof r.franchise === "string",
  );
  if (!rows.length) return null;
  return {
    rows,
    misses: Array.isArray(o.misses) ? (o.misses as CastResults["misses"]) : [],
  };
}

/** One franchise's rows from a cast, as a match: free, no call needed. */
export function castSlice(
  cast: CastResults,
  franchiseName: string,
): MatchResults | null {
  const rows: MatchRow[] = cast.rows
    .filter((r) => r.franchise === franchiseName)
    .map((r) => {
      const row: MatchRow & { franchise?: string } = { ...r };
      delete row.franchise;
      return row;
    });
  if (!rows.length) return null;
  const names = new Set(rows.map((r) => r.name.toLowerCase()));
  return {
    canonical_name: franchiseName,
    rows,
    misses: cast.misses.filter((m) => names.has(m.name.toLowerCase())),
  };
}
