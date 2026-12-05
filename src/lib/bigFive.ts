export const BIG_FIVE_TRAITS = [
  { key: "openness", label: "Openness" },
  { key: "conscientiousness", label: "Conscientiousness" },
  { key: "extraversion", label: "Extraversion" },
  { key: "agreeableness", label: "Agreeableness" },
  { key: "neuroticism", label: "Neuroticism" },
] as const;

export type BigFiveTrait = (typeof BIG_FIVE_TRAITS)[number]["key"];
export type BigFiveScale = "percentile" | "out_of_120";
export type BigFiveValue = { scale: BigFiveScale } & Record<BigFiveTrait, number>;

export function scaleMax(scale: BigFiveScale) {
  return scale === "percentile" ? 100 : 120;
}

export function isValidScore(n: unknown, scale: BigFiveScale): n is number {
  return typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= scaleMax(scale);
}

/** Returns a clean BigFiveValue, or null if the input is not one. */
export function parseBigFive(input: unknown): BigFiveValue | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const scale = raw.scale;
  if (scale !== "percentile" && scale !== "out_of_120") return null;

  const value = { scale } as BigFiveValue;
  for (const { key } of BIG_FIVE_TRAITS) {
    const n = raw[key];
    if (!isValidScore(n, scale)) return null;
    value[key] = n;
  }
  return value;
}

export function formatScore(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}
