import type { BigFiveTrait } from "@/lib/bigFive";
import type { Colour } from "@/lib/colour-pie-bank";

/* Shown in the result drawers. Edit the wording here. */

export const COLOUR_PIE_INTRO =
  "The colour pie comes from Magic: The Gathering. Each colour is a set of values: something it wants, and how it gets it. Most people are a mix of two or three.";

export const COLOUR_THEORY: Record<Colour, { subtitle: string; line: string }> =
  {
    white: {
      subtitle: "peace through order",
      line: "Fairness, duty and community. Things work when everyone plays their part.",
    },
    blue: {
      subtitle: "perfection through knowledge",
      line: "Curiosity, precision and self-improvement. Anything can be better if you understand it well enough.",
    },
    black: {
      subtitle: "satisfaction through ruthlessness",
      line: "Ambition, self-reliance and power. Nobody hands you anything, so you take it.",
    },
    red: {
      subtitle: "freedom through action",
      line: "Passion, honesty and doing what you actually want. Life is for living on your own terms.",
    },
    green: {
      subtitle: "harmony through acceptance",
      line: "Belonging, instinct and tradition. Things are already the way they're meant to be.",
    },
  };

export const COLOUR_PIE_ESSAY_URL =
  "https://homosabiens.substack.com/p/the-mtg-color-wheel";

export const BIG_FIVE_INTRO =
  "The Big Five is the model most personality researchers use. It measures five traits, each a spectrum rather than a type, so everyone sits somewhere on all five. Higher means more of that trait, and neither end is better.";

export const BIG_FIVE_THEORY: Record<BigFiveTrait, string> = {
  openness: "Curiosity, imagination and an appetite for new ideas.",
  conscientiousness: "Organisation, discipline and following through.",
  extraversion: "Drawing energy from people and activity.",
  agreeableness: "Warmth, trust and wanting to get along.",
  neuroticism: "How strongly you feel stress and worry.",
};
