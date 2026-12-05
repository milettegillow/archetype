export type SystemKind = "input" | "derived";

export const SYSTEMS = [
  { id: "big_five", name: "Big Five", kind: "input" },
  { id: "colour_pie", name: "Colour pie", kind: "input" },
  { id: "house", name: "House", kind: "derived" },
  { id: "element", name: "Element", kind: "derived" },
  { id: "alignment", name: "Alignment", kind: "derived" },
  { id: "temperament", name: "Temperament", kind: "derived" },
] as const satisfies readonly { id: string; name: string; kind: SystemKind }[];

export type SystemId = (typeof SYSTEMS)[number]["id"];
export type System = (typeof SYSTEMS)[number];

export const INPUT_SYSTEMS = SYSTEMS.filter((s) => s.kind === "input");
export const DERIVED_SYSTEMS = SYSTEMS.filter((s) => s.kind === "derived");
