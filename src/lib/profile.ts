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

export type House = (typeof HOUSES)[number];
export type Element = (typeof ELEMENTS)[number];
export type Order = (typeof ORDERS)[number];
export type Moral = (typeof MORALS)[number];
export type Temperament = (typeof TEMPERAMENTS)[number];
export type Confidence = "low" | "medium" | "high";

export type Ranked<T> = { primary: T; secondary: T };
export type Trait = { name: string; definition: string; evidence: string };

/** What the derive call returns, after checking. */
export type Profile = {
  house: Ranked<House> & { line: string };
  element: Ranked<Element> & { line: string };
  alignment: { order: Order; moral: Moral; line: string };
  temperament: Ranked<Temperament> & { line: string };
  animal: { name: string; line: string };
  dog: { breed: string; line: string };
  creature: { name: string; line: string };
  traits: Trait[];
  confidence: Confidence;
};

/** What the dashboard shows, read back from saved rows. */
export type Derived = {
  house: Ranked<House> | null;
  element: Ranked<Element> | null;
  alignment: { order: Order; moral: Moral } | null;
  temperament: Ranked<Temperament> | null;
  animal: string | null;
  dog: string | null;
  creature: string | null;
  traits: Trait[] | null;
};

export const EMPTY_DERIVED: Derived = {
  house: null,
  element: null,
  alignment: null,
  temperament: null,
  animal: null,
  dog: null,
  creature: null,
  traits: null,
};

export const DERIVED_SYSTEM_IDS = [
  "house",
  "element",
  "alignment",
  "temperament",
  "animal",
  "dog",
  "creature",
] as const;

/* Labels --------------------------------------------------------------------- */

export function capitalise(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function alignmentLabel({
  order,
  moral,
}: {
  order: Order;
  moral: Moral;
}) {
  if (order === "neutral" && moral === "neutral") return "True neutral";
  return capitalise(`${order} ${moral}`);
}

/* Checking ------------------------------------------------------------------- */

function obj(x: unknown): Record<string, unknown> | null {
  return x && typeof x === "object" && !Array.isArray(x)
    ? (x as Record<string, unknown>)
    : null;
}

function str(x: unknown, max: number): string | null {
  return typeof x === "string" && x.trim() ? x.trim().slice(0, max) : null;
}

function oneOf<T extends string>(options: readonly T[], x: unknown): T | null {
  return typeof x === "string" && (options as readonly string[]).includes(x)
    ? (x as T)
    : null;
}

function ranked<T extends string>(
  options: readonly T[],
  x: unknown,
): Ranked<T> | null {
  const o = obj(x);
  const primary = oneOf(options, o?.primary);
  const secondary = oneOf(options, o?.secondary);
  return primary && secondary && primary !== secondary
    ? { primary, secondary }
    : null;
}

function rankedWithLine<T extends string>(options: readonly T[], x: unknown) {
  const r = ranked(options, x);
  const line = str(obj(x)?.line, 400);
  return r && line ? { ...r, line } : null;
}

function named<K extends string>(x: unknown, key: K) {
  const o = obj(x);
  const value = str(o?.[key], 60);
  const line = str(o?.line, 400);
  return value && line
    ? ({ [key]: value, line } as Record<K, string> & { line: string })
    : null;
}

/** Checks the set_profile tool input, including what the schema can't express. */
export function cleanProfile(input: unknown): Profile | null {
  const o = obj(input);
  if (!o) return null;

  const house = rankedWithLine(HOUSES, o.house);
  const element = rankedWithLine(ELEMENTS, o.element);
  const temperament = rankedWithLine(TEMPERAMENTS, o.temperament);

  const a = obj(o.alignment);
  const order = oneOf(ORDERS, a?.order);
  const moral = oneOf(MORALS, a?.moral);
  const alignmentLine = str(a?.line, 400);

  const animal = named(o.animal, "name");
  const dog = named(o.dog, "breed");
  const creature = named(o.creature, "name");
  const confidence = oneOf(["low", "medium", "high"] as const, o.confidence);

  const traits = Array.isArray(o.traits) ? o.traits.map(readTrait) : [];
  const names = new Set(traits.map((t) => t?.name.toLowerCase()));

  if (
    !house ||
    !element ||
    !temperament ||
    !order ||
    !moral ||
    !alignmentLine ||
    !animal ||
    !dog ||
    !creature ||
    !confidence ||
    traits.length !== 6 ||
    traits.some((t) => !t) ||
    names.size !== 6
  ) {
    return null;
  }

  return {
    house,
    element,
    temperament,
    alignment: { order, moral, line: alignmentLine },
    animal,
    dog,
    creature,
    traits: traits as Trait[],
    confidence,
  };
}

function readTrait(x: unknown): Trait | null {
  const o = obj(x);
  const rawName = str(o?.name, 30);
  const definition = str(o?.definition, 200);
  const evidence = str(o?.evidence, 300);
  if (!rawName || !definition || !evidence) return null;
  // One word, lower case, as the dashboard shows it.
  const name = rawName.split(/\s+/)[0].toLowerCase();
  return { name, definition, evidence };
}

/** Reads saved rows back into what the dashboard shows. */
export function readDerived(
  rows: { system: string; value: unknown }[],
  traits: unknown,
): Derived {
  const by = new Map(rows.map((r) => [r.system, obj(r.value)]));
  const alignment = by.get("alignment");
  const order = oneOf(ORDERS, alignment?.order);
  const moral = oneOf(MORALS, alignment?.moral);
  const traitList = Array.isArray(traits)
    ? traits.map(readTrait).filter((t): t is Trait => !!t)
    : [];

  return {
    house: ranked(HOUSES, by.get("house")),
    element: ranked(ELEMENTS, by.get("element")),
    alignment: order && moral ? { order, moral } : null,
    temperament: ranked(TEMPERAMENTS, by.get("temperament")),
    animal: str(by.get("animal")?.name, 60),
    dog: str(by.get("dog")?.breed, 60),
    creature: str(by.get("creature")?.name, 60),
    traits: traitList.length ? traitList.slice(0, 6) : null,
  };
}

/* Tool schema ------------------------------------------------------------------ */

const line = { type: "string", description: "One sentence giving the reason." };

function rankedSchema(options: readonly string[]) {
  return {
    type: "object",
    properties: {
      primary: { type: "string", enum: options },
      secondary: {
        type: "string",
        enum: options,
        description: "Different from primary.",
      },
      line,
    },
    required: ["primary", "secondary", "line"],
    additionalProperties: false,
  };
}

/** Input schema for set_profile. Strict-compatible: array length is checked in code. */
export const SET_PROFILE_SCHEMA = {
  type: "object",
  properties: {
    house: rankedSchema(HOUSES),
    element: rankedSchema(ELEMENTS),
    alignment: {
      type: "object",
      properties: {
        order: { type: "string", enum: ORDERS },
        moral: { type: "string", enum: MORALS },
        line,
      },
      required: ["order", "moral", "line"],
      additionalProperties: false,
    },
    temperament: rankedSchema(TEMPERAMENTS),
    animal: {
      type: "object",
      properties: { name: { type: "string" }, line },
      required: ["name", "line"],
      additionalProperties: false,
    },
    dog: {
      type: "object",
      properties: { breed: { type: "string" }, line },
      required: ["breed", "line"],
      additionalProperties: false,
    },
    creature: {
      type: "object",
      properties: {
        name: {
          type: "string",
          description: "From any mythology, folklore or fairytale.",
        },
        line,
      },
      required: ["name", "line"],
      additionalProperties: false,
    },
    traits: {
      type: "array",
      description: "Exactly 6 traits.",
      items: {
        type: "object",
        properties: {
          name: { type: "string", description: "One word." },
          definition: { type: "string", description: "One short line." },
          evidence: {
            type: "string",
            description: "One line naming the data it comes from.",
          },
        },
        required: ["name", "definition", "evidence"],
        additionalProperties: false,
      },
    },
    confidence: { type: "string", enum: ["low", "medium", "high"] },
  },
  required: [
    "house",
    "element",
    "alignment",
    "temperament",
    "animal",
    "dog",
    "creature",
    "traits",
    "confidence",
  ],
  additionalProperties: false,
} as const;
