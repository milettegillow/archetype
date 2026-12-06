import type { Moral, Order } from "@/lib/profile";
import {
  ALIGNMENTS,
  ELEMENTS,
  HOUSES,
  TEMPERAMENTS,
} from "@/lib/profile-options";

/* What each option in the house, element, temperament and alignment systems
   means. Shown in the result drawers. Edit the wording here. */

export type OptionInfo = { line: string; more: string };

export const SYSTEM_INTROS = {
  house: "The four Hogwarts houses, from Harry Potter.",
  element: "The four elements, from Avatar: The Last Airbender.",
  temperament:
    "The four temperaments, a theory of personality from ancient Greece.",
  alignment:
    "From Dungeons & Dragons: how you relate to rules, and how you treat other people.",
} as const;

export const HOUSE_INFO: Record<(typeof HOUSES)[number], OptionInfo> = {
  Gryffindor: {
    line: "Courage, daring and nerve.",
    more: "Acts first and stands up for what matters, even when it's costly.",
  },
  Hufflepuff: {
    line: "Loyalty, patience and fair play.",
    more: "Steady and hard-working, and the one people trust when it counts.",
  },
  Ravenclaw: {
    line: "Wit, learning and originality.",
    more: "Values ideas for their own sake and is happiest working something out.",
  },
  Slytherin: {
    line: "Ambition, cunning and resourcefulness.",
    more: "Knows what it wants and finds a way to get it.",
  },
};

export const ELEMENT_INFO: Record<(typeof ELEMENTS)[number], OptionInfo> = {
  water: {
    line: "Adaptability, feeling and connection.",
    more: "Changes shape to get round obstacles, and draws strength from other people.",
  },
  earth: {
    line: "Endurance, loyalty and groundedness.",
    more: "Holds its position and doesn't move until it decides to.",
  },
  fire: {
    line: "Drive, will and passion.",
    more: "Brings energy to everything, and needs a direction to point it in.",
  },
  air: {
    line: "Freedom, detachment and play.",
    more: "Moves lightly, thinks sideways and hates being pinned down.",
  },
};

export const TEMPERAMENT_INFO: Record<
  (typeof TEMPERAMENTS)[number],
  OptionInfo
> = {
  sanguine: {
    line: "Sociable, enthusiastic and optimistic.",
    more: "Lights up a room and moves on to the next one quickly.",
  },
  choleric: {
    line: "Driven, decisive and direct.",
    more: "Takes charge naturally and has little patience for dithering.",
  },
  melancholic: {
    line: "Thoughtful, deep and exacting.",
    more: "Notices everything, holds high standards and feels things fully.",
  },
  phlegmatic: {
    line: "Calm, steady and easygoing.",
    more: "Hard to rattle, and the calm centre other people orbit.",
  },
};

export const ALIGNMENT_INFO: Record<`${Order}-${Moral}`, OptionInfo> = {
  "lawful-good": {
    line: "Does the right thing, by the book.",
    more: "Believes good rules make good people.",
  },
  "neutral-good": {
    line: "Does the right thing, rules optional.",
    more: "Helps where it can, however it can.",
  },
  "chaotic-good": {
    line: "Does the right thing, rules be damned.",
    more: "Trusts conscience over any authority.",
  },
  "lawful-neutral": {
    line: "The system comes first.",
    more: "Order matters more than who it benefits.",
  },
  "neutral-neutral": {
    line: "No strong pull either way.",
    more: "Keeps the balance, and picks sides case by case.",
  },
  "chaotic-neutral": {
    line: "Freedom above all.",
    more: "Answers to nobody and likes it that way.",
  },
  "lawful-evil": {
    line: "Uses the system for its own ends.",
    more: "Plays by the rules, and makes sure they favour it.",
  },
  "neutral-evil": {
    line: "Self-interest, whatever works.",
    more: "No loyalty to rules or chaos, only to itself.",
  },
  "chaotic-evil": {
    line: "Wants what it wants, now.",
    more: "Rules and other people are just in the way.",
  },
};

/** Alignments in their standard order: lawful good to chaotic evil. */
export const ALIGNMENT_ORDER = ALIGNMENTS;
