import type { Extracted } from "@/lib/extraction";

/**
 * Full results for MBTI, Enneagram, DISC and Anatomy of Love. Stored as
 * { result, details } where details has the same shape the upload extraction
 * uses, so typed and uploaded results read the same everywhere.
 */

export type ScoredTest = "mbti" | "enneagram" | "disc" | "anatomy_of_love";

export type Scores = Record<string, number>;

export type MbtiDetails = { type: string; scales: Scores | null };
export type EnneagramDetails = {
  type: number;
  wing: string | null;
  scores: Scores | null;
};
export type StyleDetails = {
  primary: string;
  secondary: string | null;
  scores: Scores | null;
};

export type TestDetails = {
  mbti: MbtiDetails;
  enneagram: EnneagramDetails;
  disc: StyleDetails;
  anatomy_of_love: StyleDetails;
};

export const SCORED_TESTS: ScoredTest[] = [
  "mbti",
  "enneagram",
  "disc",
  "anatomy_of_love",
];

export function isScoredTest(x: unknown): x is ScoredTest {
  return typeof x === "string" && (SCORED_TESTS as string[]).includes(x);
}

export const TEST_INTROS: Record<ScoredTest, string> = {
  mbti: "Sixteen types built from four preferences, based on Jung.",
  enneagram:
    "Nine types, each driven by a core motivation. Most people score on several.",
  disc: "Four behavioural styles: dominance, influence, steadiness and conscientiousness.",
  anatomy_of_love:
    "Helen Fisher's four temperaments, each linked to a brain chemical system.",
};

export const MBTI_TYPES = [
  "ISTJ",
  "ISFJ",
  "INFJ",
  "INTJ",
  "ISTP",
  "ISFP",
  "INFP",
  "INTP",
  "ESTP",
  "ESFP",
  "ENFP",
  "ENTP",
  "ESTJ",
  "ESFJ",
  "ENFJ",
  "ENTJ",
] as const;

export const MBTI_SCALES = [
  "Mind",
  "Energy",
  "Nature",
  "Tactics",
  "Identity",
] as const;

export const ENNEAGRAM_TYPES = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

export const DISC_STYLES = [
  { letter: "D", label: "Dominance" },
  { letter: "I", label: "Influence" },
  { letter: "S", label: "Steadiness" },
  { letter: "C", label: "Conscientiousness" },
] as const;

export const LOVE_STYLES = [
  "Explorer",
  "Builder",
  "Director",
  "Negotiator",
] as const;

/** The Anatomy of Love test scores each style out of 42. */
export const LOVE_MAX = 42;

/* Reading ------------------------------------------------------------------ */

function obj(x: unknown): Record<string, unknown> | null {
  return x && typeof x === "object" && !Array.isArray(x)
    ? (x as Record<string, unknown>)
    : null;
}

function str(x: unknown, max = 40): string | null {
  return typeof x === "string" && x.trim() ? x.trim().slice(0, max) : null;
}

function pct(x: unknown): number | null {
  return typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 100
    ? Math.round(x)
    : null;
}

/** Keeps the known keys, matched loosely ("Type 8", "8", "dominance", "D"). */
function pickScores(
  raw: unknown,
  keys: readonly string[],
  match: (rawKey: string, key: string) => boolean,
): Scores | null {
  const o = obj(raw);
  if (!o) return null;
  const out: Scores = {};
  for (const [k, v] of Object.entries(o)) {
    const n = pct(v);
    const key = keys.find((x) => match(k.trim().toLowerCase(), x));
    if (n !== null && key && !(key in out)) out[key] = n;
  }
  return Object.keys(out).length ? out : null;
}

const mbtiScores = (raw: unknown) =>
  pickScores(raw, MBTI_SCALES, (k, key) => k.startsWith(key.toLowerCase()));

const enneagramScores = (raw: unknown) =>
  pickScores(raw, ENNEAGRAM_TYPES, (k, key) => k.replace(/\D/g, "") === key);

const discScores = (raw: unknown) =>
  pickScores(
    raw,
    DISC_STYLES.map((s) => s.letter),
    (k, key) =>
      k === key.toLowerCase() ||
      DISC_STYLES.some(
        (s) => s.letter === key && k.startsWith(s.label.toLowerCase()),
      ),
  );

const loveScores = (raw: unknown) =>
  pickScores(raw, LOVE_STYLES, (k, key) => k.startsWith(key.toLowerCase()));

/** "entp-a" → "ENTP-A"; null unless one of the 16 types. */
export function cleanMbtiType(x: unknown): string | null {
  const m = str(x, 12)
    ?.toUpperCase()
    .match(/^([EI][SN][TF][JP])(?:\s*-\s*([AT]))?$/);
  if (!m || !(MBTI_TYPES as readonly string[]).includes(m[1])) return null;
  return m[2] ? `${m[1]}-${m[2]}` : m[1];
}

/** "8w7" or "8" → { type, wing }; null if not a type. */
export function cleanEnneagramMain(
  x: unknown,
): { type: number; wing: string | null } | null {
  const m = str(x, 8)
    ?.toLowerCase()
    .match(/^([1-9])(?:\s*w\s*([1-9]))?$/);
  if (!m) return null;
  return { type: Number(m[1]), wing: m[2] ? `${m[1]}w${m[2]}` : null };
}

/** "DI", "d/i", "D" → ["D", "I"]; null if not DISC letters. */
export function cleanDiscStyle(x: unknown): [string, string | null] | null {
  const letters = (str(x, 12) ?? "").toUpperCase().replace(/[^A-Z]/g, "");
  if (!/^[DISC]{1,2}$/.test(letters)) return null;
  return [letters[0], letters[1] ?? null];
}

function discLetter(x: string | null): string | null {
  const s = x?.trim().toLowerCase();
  if (!s) return null;
  return (
    DISC_STYLES.find(
      (d) =>
        s === d.letter.toLowerCase() || s.startsWith(d.label.toLowerCase()),
    )?.letter ?? null
  );
}

function loveStyle(x: unknown): string | null {
  const s = str(x)?.toLowerCase();
  return LOVE_STYLES.find((l) => s?.startsWith(l.toLowerCase())) ?? null;
}

function topKeys(scores: Scores | null, n: number): string[] {
  return Object.entries(scores ?? {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k]) => k);
}

/**
 * Turns form input or extracted data into trusted details, or null if there
 * isn't enough to save. Scores are whole percentages.
 */
export function cleanDetails<T extends ScoredTest>(
  test: T,
  raw: unknown,
): TestDetails[T] | null {
  const o = obj(raw);
  if (!o) return null;
  switch (test) {
    case "mbti": {
      const type = cleanMbtiType(o.type);
      return type
        ? ({ type, scales: mbtiScores(o.scales) } as TestDetails[T])
        : null;
    }
    case "enneagram": {
      const scores = enneagramScores(o.scores);
      const byType = cleanEnneagramMain(
        typeof o.type === "number" ? String(o.type) : o.type,
      );
      const byWing = cleanEnneagramMain(o.wing);
      const main =
        byWing && (!byType || byWing.type === byType.type)
          ? byWing
          : (byType ??
            (scores
              ? { type: Number(topKeys(scores, 1)[0]), wing: null }
              : null));
      return main ? ({ ...main, scores } as TestDetails[T]) : null;
    }
    case "disc": {
      const scores = discScores(o.scores);
      const p = str(o.primary);
      const sec = str(o.secondary);
      // Typed as "DI", or read from a file as letters or names ("Dominance").
      const style: [string, string | null] | null =
        p && sec
          ? discLetter(p)
            ? [discLetter(p)!, discLetter(sec)]
            : null
          : p
            ? (cleanDiscStyle(p) ??
              (discLetter(p) ? [discLetter(p)!, null] : null))
            : null;
      const top = topKeys(scores, 2);
      const chosen = style ?? (top.length ? [top[0], top[1] ?? null] : null);
      return chosen
        ? ({
            primary: chosen[0],
            secondary: chosen[1],
            scores,
          } as TestDetails[T])
        : null;
    }
    case "anatomy_of_love": {
      const scores = loveScores(o.scores);
      const top = topKeys(scores, 2);
      const primary = loveStyle(o.primary) ?? top[0] ?? null;
      if (!primary) return null;
      const secondary =
        loveStyle(o.secondary) ?? top.find((k) => k !== primary) ?? null;
      return { primary, secondary, scores } as TestDetails[T];
    }
  }
  return null;
}

/** Details from an upload, for prefilling the form. */
export function detailsFromExtraction<T extends ScoredTest>(
  e: Extracted,
  test: T,
): TestDetails[T] | null {
  return cleanDetails(test, e[test]);
}

/** Reads a stored value: details if there are any, else the old text result. */
export function readDetails<T extends ScoredTest>(
  test: T,
  value: unknown,
): TestDetails[T] | null {
  const v = obj(value);
  if (!v) return null;
  const fromDetails = cleanDetails(test, v.details);
  if (fromDetails) return fromDetails;
  const text = str(v.result, 120);
  if (!text) return null;
  switch (test) {
    case "mbti":
      return cleanDetails(test, { type: text });
    case "enneagram":
      return cleanDetails(test, { wing: text });
    case "disc":
      return cleanDetails(test, { primary: text });
    case "anatomy_of_love":
      return cleanDetails(test, { primary: text });
  }
  return null;
}

/* Showing ------------------------------------------------------------------ */

/** The short result, e.g. "ENTP-A", "8, 5", "D, I", "Explorer, Director". */
export function shortFromDetails<T extends ScoredTest>(
  test: T,
  d: TestDetails[T],
): string {
  switch (test) {
    case "mbti":
      return (d as MbtiDetails).type;
    case "enneagram": {
      const e = d as EnneagramDetails;
      const top = topKeys(e.scores, 2);
      if (top.length === 2) return top.join(", ");
      return e.wing ?? String(e.type);
    }
    case "disc": {
      const s = d as StyleDetails;
      const top = topKeys(s.scores, 2);
      if (top.length === 2) return top.join(", ");
      return [s.primary, s.secondary].filter(Boolean).join(", ");
    }
    case "anatomy_of_love": {
      const s = d as StyleDetails;
      const top = topKeys(s.scores, 2);
      if (top.length === 2) return top.join(", ");
      return [s.primary, s.secondary].filter(Boolean).join(", ");
    }
  }
  return "";
}

export const OTHER_RESULT_MAX = 24;

/** Another test's result, cut to fit the row. */
export function shortOther(result: string): string {
  const r = result.trim();
  return r.length > OTHER_RESULT_MAX
    ? `${r.slice(0, OTHER_RESULT_MAX - 1).trimEnd()}…`
    : r;
}

/** The short result for a stored value, falling back to its saved text. */
export function shortResult(test: ScoredTest, value: unknown): string | null {
  const d = readDetails(test, value);
  if (d) return shortFromDetails(test, d);
  return str(obj(value)?.result, 120);
}

/** "MBTI ENTP", "Anatomy of Love: Explorer, Director". */
export function testLabel(name: string, short: string | null, colon: boolean) {
  if (!short) return name;
  return colon ? `${name}: ${short}` : `${name} ${short}`;
}

export type ScoreBar = { label: string; value: number };

/** Every score with its label, highest first. */
export function scoreBars(test: ScoredTest, value: unknown): ScoreBar[] {
  const d = readDetails(test, value);
  if (!d) return [];
  let bars: ScoreBar[] = [];
  if (test === "mbti") {
    const s = (d as MbtiDetails).scales ?? {};
    bars = MBTI_SCALES.filter((k) => k in s).map((k) => ({
      label: k,
      value: s[k],
    }));
  } else if (test === "enneagram") {
    const s = (d as EnneagramDetails).scores ?? {};
    bars = ENNEAGRAM_TYPES.filter((k) => k in s).map((k) => ({
      label: `Type ${k}`,
      value: s[k],
    }));
  } else if (test === "disc") {
    const s = (d as StyleDetails).scores ?? {};
    bars = DISC_STYLES.filter((x) => x.letter in s).map((x) => ({
      label: x.label,
      value: s[x.letter],
    }));
  } else {
    const s = (d as StyleDetails).scores ?? {};
    bars = LOVE_STYLES.filter((k) => k in s).map((k) => ({
      label: k,
      value: s[k],
    }));
  }
  return bars.sort((a, b) => b.value - a.value);
}

const CLAUDE_NAMES: Record<ScoredTest, string> = {
  mbti: "MBTI",
  enneagram: "Enneagram",
  disc: "DISC",
  anatomy_of_love: "Anatomy of Love",
};

/** One line for Claude with every score, e.g. "Enneagram: 8w7. Scores: …". */
export function describeScores(
  test: ScoredTest,
  value: unknown,
): string | null {
  const d = readDetails(test, value);
  if (!d) {
    const text = str(obj(value)?.result, 120);
    return text ? `${CLAUDE_NAMES[test]}: ${text}` : null;
  }
  let main: string;
  if (test === "mbti") main = (d as MbtiDetails).type;
  else if (test === "enneagram") {
    const e = d as EnneagramDetails;
    main = e.wing ?? `type ${e.type}`;
  } else {
    const s = d as StyleDetails;
    const names =
      test === "disc"
        ? [s.primary, s.secondary].map(
            (l) => DISC_STYLES.find((x) => x.letter === l)?.label ?? l,
          )
        : [s.primary, s.secondary];
    main = names.filter(Boolean).join(", then ");
  }
  const bars = scoreBars(test, value);
  const scores = bars.length
    ? `. Scores as percentages: ${bars.map((b) => `${b.label} ${b.value}`).join(", ")}`
    : "";
  return `${CLAUDE_NAMES[test]}: ${main}${scores}`;
}
