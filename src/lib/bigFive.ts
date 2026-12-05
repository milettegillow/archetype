export const BIG_FIVE_TRAITS = [
  { key: "openness", label: "Openness" },
  { key: "conscientiousness", label: "Conscientiousness" },
  { key: "extraversion", label: "Extraversion" },
  { key: "agreeableness", label: "Agreeableness" },
  { key: "neuroticism", label: "Neuroticism" },
] as const;

export type BigFiveTrait = (typeof BIG_FIVE_TRAITS)[number]["key"];

/** What is saved now: whole percentages, 0 to 100. */
export type BigFiveValue = { scale: "percent" } & Record<BigFiveTrait, number>;

function isWholePercent(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 100;
}

/** Strict check for saving: scale "percent" and whole numbers from 0 to 100. */
export function parseBigFiveInput(input: unknown): BigFiveValue | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  if (raw.scale !== "percent") return null;

  const value = { scale: "percent" } as BigFiveValue;
  for (const { key } of BIG_FIVE_TRAITS) {
    const n = raw[key];
    if (!isWholePercent(n)) return null;
    value[key] = n;
  }
  return value;
}

/**
 * Lenient reader for stored rows and extracted results. Accepts "percent",
 * the older "percentile" (both 0 to 100) and "out_of_120", and returns whole
 * percentages.
 */
export function readBigFive(input: unknown): BigFiveValue | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const max =
    raw.scale === "percent" || raw.scale === "percentile"
      ? 100
      : raw.scale === "out_of_120"
        ? 120
        : null;
  if (max === null) return null;

  const value = { scale: "percent" } as BigFiveValue;
  for (const { key } of BIG_FIVE_TRAITS) {
    const n = raw[key];
    if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > max)
      return null;
    value[key] = Math.round((n / max) * 100);
  }
  return value;
}

/** Parses what someone typed: whole number 0 to 100, with an optional "%". */
export function parsePercentText(text: string): number | null {
  const cleaned = text.replace(/%/g, "").trim();
  if (!/^\d{1,3}$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return n <= 100 ? n : null;
}

export function formatPercent(n: number) {
  return `${Math.round(n)}%`;
}
