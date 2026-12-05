/**
 * Character match scoring. Systems score out of 3 (colour pie, element,
 * house); traits score out of 6; total out of 9.
 */
import type { Colour } from "./colour-pie-bank";

export type RankedPair<T extends string = string> = {
  primary: T;
  secondary: T;
};

function sameSet(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((x) => b.includes(x));
}

function containsAll(outer: readonly string[], inner: readonly string[]) {
  return inner.every((x) => outer.includes(x));
}

/**
 * Colour pie, with the user's colours U (1 to 3) and the character's colours C.
 * - |U| = 3: 1 if C contains all three; 0.5 if exactly two are shared; else 0
 * - |U| = 2: 1 if C is exactly U; 0.5 if C is U plus one more colour; else 0
 * - |U| = 1: 1 if C is exactly U; 0.5 if C is U plus one other colour; else 0
 */
export function colourScore(
  user: readonly Colour[],
  character: readonly Colour[],
): number {
  const u = [...new Set(user)];
  const c = [...new Set(character)];
  if (u.length === 3) {
    if (containsAll(c, u)) return 1;
    const shared = u.filter((x) => c.includes(x)).length;
    return shared === 2 ? 0.5 : 0;
  }
  if (u.length === 2 || u.length === 1) {
    if (sameSet(c, u)) return 1;
    if (c.length === u.length + 1 && containsAll(c, u)) return 0.5;
    return 0;
  }
  return 0;
}

/** Element or house: 1 if the character's primary is the user's primary, 0.5 if it's their secondary. */
export function rankedScore(
  user: RankedPair,
  characterPrimary: string,
): number {
  if (characterPrimary === user.primary) return 1;
  if (characterPrimary === user.secondary) return 0.5;
  return 0;
}

export type UserSystems = {
  colours: Colour[];
  element: RankedPair;
  house: RankedPair;
};

export type CharacterSystems = {
  colours: Colour[];
  element: RankedPair;
  house: RankedPair;
};

export function systemsScore(
  user: UserSystems,
  character: CharacterSystems,
): number {
  return (
    colourScore(user.colours, character.colours) +
    rankedScore(user.element, character.element.primary) +
    rankedScore(user.house, character.house.primary)
  );
}

/** Traits are each 0, 0.5 or 1; anything else is snapped to the nearest. */
export function snapTraitScore(n: unknown): number {
  if (typeof n !== "number" || !Number.isFinite(n)) return 0;
  return Math.min(1, Math.max(0, Math.round(n * 2) / 2));
}

export type ScoredRow = { total: number; traits: number; core_fit: number };

/** Sort by total, then traits, then core fit, all descending. */
export function compareRows(a: ScoredRow, b: ScoredRow): number {
  return b.total - a.total || b.traits - a.traits || b.core_fit - a.core_fit;
}
