/**
 * JSON schemas for each system's stored value, shared by every Claude tool
 * that produces or revises a result, plus matching validators.
 * All schemas are strict-compatible: array lengths are checked in code.
 */
import { COLOURS, type Colour } from "@/lib/colour-pie-bank";
import {
  ELEMENTS,
  HOUSES,
  MORALS,
  ORDERS,
  TEMPERAMENTS,
} from "@/lib/profile-options";

const line = {
  type: "string",
  description: "One sentence giving the reason.",
} as const;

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
    },
    required: ["primary", "secondary"],
    additionalProperties: false,
  } as const;
}

export const colourPieSchema = {
  type: "object",
  properties: {
    colours: {
      type: "array",
      description: "One to three distinct colours, strongest first.",
      items: { type: "string", enum: COLOURS },
    },
    reasons: {
      type: "array",
      description: "One per colour, in the same order as colours.",
      items: {
        type: "object",
        properties: { colour: { type: "string", enum: COLOURS }, line },
        required: ["colour", "line"],
        additionalProperties: false,
      },
    },
    summary: { type: "string", description: "One sentence." },
  },
  required: ["colours", "reasons", "summary"],
  additionalProperties: false,
} as const;

export const houseSchema = rankedSchema(HOUSES);
export const elementSchema = rankedSchema(ELEMENTS);
export const temperamentSchema = rankedSchema(TEMPERAMENTS);

export const alignmentSchema = {
  type: "object",
  properties: {
    order: { type: "string", enum: ORDERS },
    moral: { type: "string", enum: MORALS },
  },
  required: ["order", "moral"],
  additionalProperties: false,
} as const;

export const animalSchema = {
  type: "object",
  properties: { name: { type: "string" } },
  required: ["name"],
  additionalProperties: false,
} as const;

export const dogSchema = {
  type: "object",
  properties: { breed: { type: "string" } },
  required: ["breed"],
  additionalProperties: false,
} as const;

export const creatureSchema = {
  type: "object",
  properties: {
    name: {
      type: "string",
      description:
        "A kind of being from mythology, folklore or fairytales, such as a kitsune, griffin, selkie or phoenix. Never a named individual, god or character.",
    },
  },
  required: ["name"],
  additionalProperties: false,
} as const;

export const SYSTEM_SCHEMAS = {
  colour_pie: colourPieSchema,
  house: houseSchema,
  element: elementSchema,
  alignment: alignmentSchema,
  temperament: temperamentSchema,
  animal: animalSchema,
  dog: dogSchema,
  creature: creatureSchema,
} as const;

export type ArguableSystem = keyof typeof SYSTEM_SCHEMAS;
export const ARGUABLE_SYSTEMS = Object.keys(SYSTEM_SCHEMAS) as ArguableSystem[];

export function isArguableSystem(x: unknown): x is ArguableSystem {
  return typeof x === "string" && x in SYSTEM_SCHEMAS;
}

/** Adds a reason line to a value schema, for tools that return both. */
export function withLine<
  S extends { properties: object; required: readonly string[] },
>(schema: S) {
  return {
    ...schema,
    properties: { ...schema.properties, line },
    required: [...schema.required, "line"],
  };
}

/* Validators -------------------------------------------------------------- */

function obj(x: unknown): Record<string, unknown> | null {
  return x && typeof x === "object" && !Array.isArray(x)
    ? (x as Record<string, unknown>)
    : null;
}

export function text(x: unknown, max: number): string | null {
  return typeof x === "string" && x.trim() ? x.trim().slice(0, max) : null;
}

export function oneOf<T extends string>(
  options: readonly T[],
  x: unknown,
): T | null {
  return typeof x === "string" && (options as readonly string[]).includes(x)
    ? (x as T)
    : null;
}

function ranked<T extends string>(options: readonly T[], x: unknown) {
  const o = obj(x);
  const primary = oneOf(options, o?.primary);
  const secondary = oneOf(options, o?.secondary);
  return primary && secondary && primary !== secondary
    ? { primary, secondary }
    : null;
}

export type ColourPieValue = {
  colours: Colour[];
  /** Reason lines for the chosen colours, in the same order. */
  reasons: { colour: Colour; line: string }[];
  summary: string;
  /** 0 to 100 per colour. Missing on results saved before strengths existed. */
  strengths?: Record<Colour, number>;
  /** One line per colour, chosen or not. Missing on older results. */
  allReasons?: Record<Colour, string>;
};

function readStrengths(x: unknown): Record<Colour, number> | undefined {
  const o = obj(x);
  if (!o) return undefined;
  const out = {} as Record<Colour, number>;
  for (const c of COLOURS) {
    const n = o[c];
    if (typeof n !== "number" || !Number.isFinite(n)) return undefined;
    out[c] = Math.round(Math.min(Math.max(n, 0), 100));
  }
  return out;
}

function readReasonMap(x: unknown): Record<Colour, string> | undefined {
  const o = obj(x);
  if (!o) return undefined;
  const out = {} as Record<Colour, string>;
  for (const c of COLOURS) {
    const l = text(o[c], 400);
    if (!l) return undefined;
    out[c] = l;
  }
  return out;
}

/**
 * Reads a colour pie value. Accepts the current shape (strengths, and a reason
 * per colour) and the older one (a reason per chosen colour, no strengths).
 */
export function validateColourPie(x: unknown): ColourPieValue | null {
  const o = obj(x);
  if (!o) return null;
  const colours = Array.isArray(o.colours) ? o.colours : [];
  const summary = text(o.summary, 400);
  if (colours.length < 1 || colours.length > 3 || !summary) return null;
  if (!colours.every((c) => oneOf(COLOURS, c))) return null;
  if (new Set(colours).size !== colours.length) return null;
  const chosen = colours as Colour[];

  if (Array.isArray(o.reasons)) {
    const reasons = o.reasons;
    if (reasons.length !== chosen.length) return null;
    const clean = reasons.map((r, i) => {
      const rr = obj(r);
      const l = text(rr?.line, 400);
      return rr?.colour === chosen[i] && l
        ? { colour: chosen[i], line: l }
        : null;
    });
    if (clean.some((r) => !r)) return null;
    const strengths = readStrengths(o.strengths);
    return {
      colours: chosen,
      reasons: clean as ColourPieValue["reasons"],
      summary,
      ...(strengths ? { strengths } : {}),
    };
  }

  const allReasons = readReasonMap(o.reasons);
  const strengths = readStrengths(o.strengths);
  if (!allReasons || !strengths) return null;
  return {
    colours: chosen,
    reasons: chosen.map((c) => ({ colour: c, line: allReasons[c] })),
    summary,
    strengths,
    allReasons,
  };
}

/** Checks a value for any arguable system. Returns the cleaned value or null. */
export function validateSystemValue(
  system: ArguableSystem,
  x: unknown,
): Record<string, unknown> | null {
  switch (system) {
    case "colour_pie":
      return validateColourPie(x);
    case "house":
      return ranked(HOUSES, x);
    case "element":
      return ranked(ELEMENTS, x);
    case "temperament":
      return ranked(TEMPERAMENTS, x);
    case "alignment": {
      const o = obj(x);
      const order = oneOf(ORDERS, o?.order);
      const moral = oneOf(MORALS, o?.moral);
      return order && moral ? { order, moral } : null;
    }
    case "animal":
    case "creature": {
      const name = text(obj(x)?.name, 60);
      return name ? { name } : null;
    }
    case "dog": {
      const breed = text(obj(x)?.breed, 60);
      return breed ? { breed } : null;
    }
  }
}
