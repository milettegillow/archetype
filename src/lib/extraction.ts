import { readBigFive, type BigFiveValue } from "@/lib/bigFive";
import { TEST_NAMES, type TestId } from "@/lib/tests";

export const EXTRACTED_TYPES = [
  "big_five",
  "mbti",
  "enneagram",
  "disc",
  "anatomy_of_love",
  "other",
  "not_a_result",
] as const;

export type ExtractedType = (typeof EXTRACTED_TYPES)[number];
type Scores = Record<string, number> | null;

export type Extracted = {
  test_type: ExtractedType;
  test_name: string;
  big_five: BigFiveValue | null;
  mbti: { type: string; scales: Scores } | null;
  enneagram: { type: number; wing: string | null; scores: Scores } | null;
  disc: { primary: string; secondary: string | null; scores: Scores } | null;
  anatomy_of_love: {
    primary: string;
    secondary: string | null;
    scores: Scores;
  } | null;
  other: { summary: string } | null;
};

const nullableScores = {
  type: ["object", "null"],
  additionalProperties: { type: "number" },
};

/** JSON schema for the report_result tool input. */
export const REPORT_RESULT_SCHEMA = {
  type: "object",
  properties: {
    test_type: { type: "string", enum: EXTRACTED_TYPES },
    test_name: {
      type: "string",
      description:
        'The test as named in the file, e.g. "IPIP Big Five", "16Personalities", "Truity Enneagram".',
    },
    big_five: {
      type: ["object", "null"],
      properties: {
        scale: { type: "string", enum: ["percentile", "out_of_120"] },
        openness: { type: "number" },
        conscientiousness: { type: "number" },
        extraversion: { type: "number" },
        agreeableness: { type: "number" },
        neuroticism: { type: "number" },
      },
      required: [
        "scale",
        "openness",
        "conscientiousness",
        "extraversion",
        "agreeableness",
        "neuroticism",
      ],
    },
    mbti: {
      type: ["object", "null"],
      properties: {
        type: {
          type: "string",
          description:
            'Four letters, plus "-A" or "-T" only if shown, e.g. "ENTP" or "INFJ-T".',
        },
        scales: {
          ...nullableScores,
          description:
            "Percentages shown for each scale, keyed by Mind, Energy, Nature, Tactics or Identity.",
        },
      },
      required: ["type", "scales"],
    },
    enneagram: {
      type: ["object", "null"],
      properties: {
        type: { type: "integer", minimum: 1, maximum: 9 },
        wing: {
          type: ["string", "null"],
          description: 'Such as "7w8". Null if not shown.',
        },
        scores: {
          ...nullableScores,
          description:
            'Scores as percentages, keyed by type number, e.g. {"1": 12}. Convert to percentages if shown another way.',
        },
      },
      required: ["type", "wing", "scores"],
    },
    disc: {
      type: ["object", "null"],
      properties: {
        primary: { type: "string", description: "One letter: D, I, S or C." },
        secondary: {
          type: ["string", "null"],
          description: "One letter, or null if not shown.",
        },
        scores: {
          ...nullableScores,
          description:
            "Scores as percentages, keyed by D, I, S and C. Convert to percentages if shown another way.",
        },
      },
      required: ["primary", "secondary", "scores"],
    },
    anatomy_of_love: {
      type: ["object", "null"],
      properties: {
        primary: {
          type: "string",
          description: "Explorer, Builder, Director or Negotiator.",
        },
        secondary: { type: ["string", "null"] },
        scores: {
          ...nullableScores,
          description:
            "Scores as percentages, keyed by Explorer, Builder, Director and Negotiator. The test reports them out of 42: convert those to percentages.",
        },
      },
      required: ["primary", "secondary", "scores"],
    },
    other: {
      type: ["object", "null"],
      properties: {
        summary: {
          type: "string",
          description: "The result in one short line.",
        },
      },
      required: ["summary"],
    },
  },
  required: [
    "test_type",
    "test_name",
    "big_five",
    "mbti",
    "enneagram",
    "disc",
    "anatomy_of_love",
    "other",
  ],
} as const;

/* Cleaning ------------------------------------------------------------------ */

function obj(x: unknown): Record<string, unknown> | null {
  return x && typeof x === "object" && !Array.isArray(x)
    ? (x as Record<string, unknown>)
    : null;
}

function str(x: unknown, max = 80): string | null {
  return typeof x === "string" && x.trim() ? x.trim().slice(0, max) : null;
}

function scores(x: unknown): Scores {
  const o = obj(x);
  if (!o) return null;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(o).slice(0, 20)) {
    if (typeof v === "number" && Number.isFinite(v)) out[k.slice(0, 40)] = v;
  }
  return Object.keys(out).length ? out : null;
}

/** Turns the model's tool input into a trusted Extracted object, or null. */
export function cleanExtraction(input: unknown): Extracted | null {
  const o = obj(input);
  if (!o) return null;
  const test_type = o.test_type;
  if (
    typeof test_type !== "string" ||
    !(EXTRACTED_TYPES as readonly string[]).includes(test_type)
  ) {
    return null;
  }

  const mbti = obj(o.mbti);
  const enneagram = obj(o.enneagram);
  const disc = obj(o.disc);
  const love = obj(o.anatomy_of_love);
  const other = obj(o.other);
  const ennType = enneagram?.type;

  return {
    test_type: test_type as ExtractedType,
    test_name: str(o.test_name) ?? "",
    // Converted to whole percentages, whatever scale the file used.
    big_five: readBigFive(o.big_five),
    mbti:
      mbti && str(mbti.type, 8)
        ? {
            type: str(mbti.type, 8)!.toUpperCase(),
            scales: scores(mbti.scales),
          }
        : null,
    enneagram:
      enneagram &&
      typeof ennType === "number" &&
      Number.isInteger(ennType) &&
      ennType >= 1 &&
      ennType <= 9
        ? {
            type: ennType,
            wing: str(enneagram.wing, 8),
            scores: scores(enneagram.scores),
          }
        : null,
    disc:
      disc && str(disc.primary, 20)
        ? {
            primary: str(disc.primary, 20)!,
            secondary: str(disc.secondary, 20),
            scores: scores(disc.scores),
          }
        : null,
    anatomy_of_love:
      love && str(love.primary, 20)
        ? {
            primary: str(love.primary, 20)!,
            secondary: str(love.secondary, 20),
            scores: scores(love.scores),
          }
        : null,
    other:
      other && str(other.summary, 120)
        ? { summary: str(other.summary, 120)! }
        : null,
  };
}

/** The short result shown on a test's button, e.g. "ENTP", "7w8", "DI", "Explorer". */
export function mainResult(
  e: Extracted,
  test: Exclude<TestId, "big_five">,
): string | null {
  switch (test) {
    case "mbti":
      return e.mbti?.type ?? null;
    case "enneagram":
      return e.enneagram
        ? (e.enneagram.wing ?? String(e.enneagram.type))
        : null;
    case "disc": {
      if (!e.disc) return null;
      const { primary, secondary } = e.disc;
      if (primary.length === 1 && secondary?.length === 1)
        return `${primary}${secondary}`.toUpperCase();
      return primary;
    }
    case "anatomy_of_love":
      return e.anatomy_of_love?.primary ?? null;
    case "other":
      return e.other?.summary ?? null;
  }
}

/** Display name for what the file turned out to be. */
export function extractedName(e: Extracted): string {
  if (e.test_type === "other" || e.test_type === "not_a_result")
    return e.test_name || "another test";
  return TEST_NAMES[e.test_type];
}
