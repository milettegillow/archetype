/* Options, in the order they are spread around each gauge ------------------ */

export const HOUSES = [
  "Gryffindor",
  "Hufflepuff",
  "Ravenclaw",
  "Slytherin",
] as const;
export const ELEMENTS = ["water", "earth", "fire", "air"] as const;
export const ORDERS = ["lawful", "neutral", "chaotic"] as const;
export const MORALS = ["good", "neutral", "evil"] as const;
export const TEMPERAMENTS = [
  "sanguine",
  "choleric",
  "melancholic",
  "phlegmatic",
] as const;

/** Lawful good to chaotic evil, reading each moral row from lawful to chaotic. */
export const ALIGNMENTS = MORALS.flatMap((moral) =>
  ORDERS.map((order) => ({ order, moral })),
);
