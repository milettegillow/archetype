/**
 * Colour pie scoring, in code. Relative imports only, so tests can load it
 * without path aliases.
 */
import { COLOURS, type Colour } from "./colour-pie-bank";

export type Strengths = Record<Colour, number>;

/** -2 strongly a, -1 leaning a, 0 both equally, 1 leaning b, 2 strongly b. */
export type SliderAnswer = { a: Colour; b: Colour; value: number };
/** -2 disagree to 2 agree. */
export type StatementScore = { colour: Colour; value: number };

/** Each colour is in 8 sliders worth up to 2, and 2 statements worth up to 4. */
export const MAX_RAW = 8 * 2 + 2 * 4;

function zero(): Strengths {
  return Object.fromEntries(COLOURS.map((c) => [c, 0])) as Strengths;
}

export function rawPoints(
  sliders: SliderAnswer[],
  statements: StatementScore[],
): Strengths {
  const points = zero();
  for (const { a, b, value } of sliders) {
    if (value === 0) {
      points[a] += 0.5;
      points[b] += 0.5;
    } else {
      points[value < 0 ? a : b] += Math.abs(value) >= 2 ? 2 : 1;
    }
  }
  for (const { colour, value } of statements) {
    points[colour] += Math.min(Math.max(value, -2), 2) + 2;
  }
  return points;
}

/** Raw strengths, 0 to 100 per colour. */
export function rawStrengths(
  sliders: SliderAnswer[],
  statements: StatementScore[],
): Strengths {
  const points = rawPoints(sliders, statements);
  return Object.fromEntries(
    COLOURS.map((c) => [c, Math.round((points[c] / MAX_RAW) * 100)]),
  ) as Strengths;
}

/**
 * Picks the colours from final strengths, strongest first: always the first,
 * the second if within 30 of it, the third only if the second was taken and
 * it's within 15 of the second.
 */
export function chooseColours(strengths: Strengths): Colour[] {
  const sorted = [...COLOURS].sort(
    (x, y) =>
      strengths[y] - strengths[x] || COLOURS.indexOf(x) - COLOURS.indexOf(y),
  );
  const [first, second, third] = sorted;
  const chosen: Colour[] = [first];
  if (strengths[second] >= strengths[first] - 30) {
    chosen.push(second);
    if (strengths[third] >= strengths[second] - 15) chosen.push(third);
  }
  return chosen;
}

/** Keeps Claude's adjusted strengths within 20 of the raw ones, and in 0 to 100. */
export function clampAdjusted(raw: Strengths, adjusted: Strengths): Strengths {
  return Object.fromEntries(
    COLOURS.map((c) => {
      const lo = Math.max(0, raw[c] - 20);
      const hi = Math.min(100, raw[c] + 20);
      return [c, Math.round(Math.min(Math.max(adjusted[c], lo), hi))];
    }),
  ) as Strengths;
}

/** Socket glow for a chosen colour. */
export function glowOpacity(strength: number) {
  return 0.4 + (0.6 * Math.min(Math.max(strength, 0), 100)) / 100;
}
