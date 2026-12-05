/**
 * Colour pie question bank. Edit the wording here; the flow logic lives in
 * src/lib/colourPie.ts. Colour names are never shown during the questions.
 */

export const COLOURS = ["white", "blue", "black", "red", "green"] as const;
export type Colour = (typeof COLOURS)[number];

export const COLOUR_NAMES: Record<Colour, string> = {
  white: "White",
  blue: "Blue",
  black: "Black",
  red: "Red",
  green: "Green",
};

/** Socket colours on the dial, also used for small colour dots. */
export const COLOUR_HEX: Record<Colour, string> = {
  white: "#f1e9c9",
  blue: "#3d7fc4",
  black: "#3a3340",
  red: "#c4453d",
  green: "#4c8a4f",
};

export const PAIR_PROMPT = "Which matters more to you?";
export const SCALE_LOW = "Disagree";
export const SCALE_HIGH = "Agree";
export const NOTE_LABEL = "Anything to add?";

export type PairOption = { colour: Colour; text: string };
export type Pair = { id: string; options: [PairOption, PairOption] };

export const PAIRS: Pair[] = [
  {
    id: "white-blue",
    options: [
      { colour: "white", text: "Everyone playing by the same rules" },
      { colour: "blue", text: "Getting it exactly right" },
    ],
  },
  {
    id: "white-black",
    options: [
      { colour: "white", text: "Doing what's right for the group" },
      { colour: "black", text: "Doing what's right for you" },
    ],
  },
  {
    id: "white-red",
    options: [
      { colour: "white", text: "Keeping your promises" },
      { colour: "red", text: "Following your heart" },
    ],
  },
  {
    id: "white-green",
    options: [
      { colour: "white", text: "Building a better system" },
      { colour: "green", text: "Trusting what's already there" },
    ],
  },
  {
    id: "blue-black",
    options: [
      { colour: "blue", text: "Understanding how it works" },
      { colour: "black", text: "Making it work for you" },
    ],
  },
  {
    id: "blue-red",
    options: [
      { colour: "blue", text: "Thinking it through first" },
      { colour: "red", text: "Acting on instinct" },
    ],
  },
  {
    id: "blue-green",
    options: [
      { colour: "blue", text: "Becoming who you could be" },
      { colour: "green", text: "Accepting who you are" },
    ],
  },
  {
    id: "black-red",
    options: [
      { colour: "black", text: "Playing the long game" },
      { colour: "red", text: "Living in the moment" },
    ],
  },
  {
    id: "black-green",
    options: [
      { colour: "black", text: "Rising above where you started" },
      { colour: "green", text: "Knowing where you belong" },
    ],
  },
  {
    id: "red-green",
    options: [
      { colour: "red", text: "Breaking free" },
      { colour: "green", text: "Putting down roots" },
    ],
  },
];

export type Statement = { id: string; colour: Colour; text: string };

export const STATEMENTS: Statement[] = [
  {
    id: "white-1",
    colour: "white",
    text: "Rules exist for good reasons, even when I can't see them.",
  },
  {
    id: "white-2",
    colour: "white",
    text: "I'd give up something I want for the good of my community.",
  },
  {
    id: "blue-1",
    colour: "blue",
    text: "I'd rather understand something than enjoy it.",
  },
  {
    id: "blue-2",
    colour: "blue",
    text: "I'm always working on a better version of myself.",
  },
  {
    id: "black-1",
    colour: "black",
    text: "Most people would act like me if they were honest about it.",
  },
  {
    id: "black-2",
    colour: "black",
    text: "Ambition is nothing to apologise for.",
  },
  { id: "red-1", colour: "red", text: "I trust my gut over a plan." },
  {
    id: "red-2",
    colour: "red",
    text: "I'd rather regret something I did than something I didn't.",
  },
  {
    id: "green-1",
    colour: "green",
    text: "Some things are the way they are for a reason, and that's fine.",
  },
  {
    id: "green-2",
    colour: "green",
    text: "I feel most like myself outdoors or with my people.",
  },
];

/** Colours ranked 2nd, 3rd and 4th by the sight test get their statements asked. */
export const STATEMENT_RANKS = [1, 2, 3];
