/**
 * Colour pie question bank. Edit the wording here; the flow logic lives in
 * src/lib/colourPie.ts and the scoring in src/lib/colour-pie-score.ts. Colour names are never shown during the questions.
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

export const SLIDER_PROMPT = "Which pulls you more?";
export const SCALE_LOW = "Disagree";
export const SCALE_HIGH = "Agree";
export const NOTE_LABEL = "Anything to add?";

export type SliderSide = { colour: Colour; text: string };

/**
 * One question per pair of colours about what you want (ends) and one about
 * how you get it (means). Answers run from -2 (strongly a) to 2 (strongly b).
 */
export type SliderQuestion = {
  id: string;
  kind: "ends" | "means";
  a: SliderSide;
  b: SliderSide;
};

export const SLIDERS: SliderQuestion[] = [
  {
    id: "white-blue-ends",
    kind: "ends",
    a: { colour: "white", text: "A world where everyone's treated fairly" },
    b: { colour: "blue", text: "A world where everything's understood" },
  },
  {
    id: "white-black-ends",
    kind: "ends",
    a: { colour: "white", text: "Security for the people around you" },
    b: { colour: "black", text: "The power to get what you want" },
  },
  {
    id: "white-red-ends",
    kind: "ends",
    a: { colour: "white", text: "Peace and stability" },
    b: { colour: "red", text: "Freedom to be fully yourself" },
  },
  {
    id: "white-green-ends",
    kind: "ends",
    a: { colour: "white", text: "A society that's just" },
    b: { colour: "green", text: "A world in natural balance" },
  },
  {
    id: "blue-black-ends",
    kind: "ends",
    a: { colour: "blue", text: "Getting it exactly right" },
    b: { colour: "black", text: "Getting what you want" },
  },
  {
    id: "blue-red-ends",
    kind: "ends",
    a: { colour: "blue", text: "Becoming the best version of yourself" },
    b: { colour: "red", text: "Being exactly who you are" },
  },
  {
    id: "blue-green-ends",
    kind: "ends",
    a: { colour: "blue", text: "Progress" },
    b: { colour: "green", text: "Contentment" },
  },
  {
    id: "black-red-ends",
    kind: "ends",
    a: { colour: "black", text: "The power to shape things" },
    b: { colour: "red", text: "No one telling you what to do" },
  },
  {
    id: "black-green-ends",
    kind: "ends",
    a: { colour: "black", text: "Rising as high as you can" },
    b: { colour: "green", text: "Being part of something bigger" },
  },
  {
    id: "red-green-ends",
    kind: "ends",
    a: { colour: "red", text: "Adventure" },
    b: { colour: "green", text: "Belonging" },
  },
  {
    id: "white-blue-means",
    kind: "means",
    a: { colour: "white", text: "Agree the rules and stick to them" },
    b: { colour: "blue", text: "Study the problem until it's solved" },
  },
  {
    id: "white-black-means",
    kind: "means",
    a: { colour: "white", text: "Do what's expected of you" },
    b: { colour: "black", text: "Use every advantage you've got" },
  },
  {
    id: "white-red-means",
    kind: "means",
    a: { colour: "white", text: "Honour your commitments" },
    b: { colour: "red", text: "Honour your feelings" },
  },
  {
    id: "white-green-means",
    kind: "means",
    a: { colour: "white", text: "Build better structures" },
    b: { colour: "green", text: "Let things grow the way they're meant to" },
  },
  {
    id: "blue-black-means",
    kind: "means",
    a: { colour: "blue", text: "Learn everything first" },
    b: { colour: "black", text: "Seize the opening when it comes" },
  },
  {
    id: "blue-red-means",
    kind: "means",
    a: { colour: "blue", text: "Work it out on paper" },
    b: { colour: "red", text: "Learn by throwing yourself in" },
  },
  {
    id: "blue-green-means",
    kind: "means",
    a: { colour: "blue", text: "Change what isn't working" },
    b: { colour: "green", text: "Trust the way things are" },
  },
  {
    id: "black-red-means",
    kind: "means",
    a: { colour: "black", text: "Wait, then strike" },
    b: { colour: "red", text: "Go all in on what you love" },
  },
  {
    id: "black-green-means",
    kind: "means",
    a: { colour: "black", text: "Make your own luck" },
    b: { colour: "green", text: "Trust the natural order" },
  },
  {
    id: "red-green-means",
    kind: "means",
    a: { colour: "red", text: "Break free of what holds you back" },
    b: { colour: "green", text: "Put down roots and grow" },
  },
];

export type Statement = { id: string; colour: Colour; text: string };

/** Two per colour, all asked after the sliders. */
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
  {
    id: "red-1",
    colour: "red",
    text: "I'd rather live honestly than comfortably.",
  },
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
