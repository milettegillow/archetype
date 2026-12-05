import {
  COLOURS,
  PAIRS,
  STATEMENT_RANKS,
  STATEMENTS,
  type Colour,
  type Statement,
} from "@/lib/colour-pie-bank";

export const TOTAL_STEPS = PAIRS.length + STATEMENT_RANKS.length * 2; // 16
const STORAGE_KEY = "archetype:colour-pie";

export type StatementAnswer = { value: number; text: string };

/** Everything needed to resume. Random choices are made once and stored. */
export type Progress = {
  version: 1;
  /** Pair ids in the order asked, and whether each shows its options swapped. */
  pairOrder: { id: string; swapped: boolean }[];
  /** Random colour order used only to break tally ties. */
  tieBreak: Colour[];
  /** All statement ids, pre-shuffled; filtered to the chosen colours. */
  statementOrder: string[];
  pairAnswers: Record<string, Colour>;
  statementAnswers: Record<string, StatementAnswer>;
  step: number;
};

function shuffle<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function newProgress(): Progress {
  return {
    version: 1,
    pairOrder: shuffle(PAIRS).map((p) => ({
      id: p.id,
      swapped: Math.random() < 0.5,
    })),
    tieBreak: shuffle(COLOURS),
    statementOrder: shuffle(STATEMENTS).map((s) => s.id),
    pairAnswers: {},
    statementAnswers: {},
    step: 0,
  };
}

export function tallies(progress: Progress): Record<Colour, number> {
  const t = Object.fromEntries(COLOURS.map((c) => [c, 0])) as Record<
    Colour,
    number
  >;
  for (const colour of Object.values(progress.pairAnswers)) t[colour] += 1;
  return t;
}

export function ranking(progress: Progress): Colour[] {
  const t = tallies(progress);
  return [...COLOURS].sort(
    (a, b) =>
      t[b] - t[a] ||
      progress.tieBreak.indexOf(a) - progress.tieBreak.indexOf(b),
  );
}

/** The six statements to ask, for the colours ranked 2nd to 4th, in shuffled order. */
export function chosenStatements(progress: Progress): Statement[] {
  const ranked = ranking(progress);
  const colours = new Set(STATEMENT_RANKS.map((i) => ranked[i]));
  return progress.statementOrder
    .map((id) => STATEMENTS.find((s) => s.id === id))
    .filter((s): s is Statement => !!s && colours.has(s.colour));
}

export function answeredCount(progress: Progress) {
  const pairs = Object.keys(progress.pairAnswers).length;
  const statements = chosenStatements(progress).filter(
    (s) => progress.statementAnswers[s.id],
  ).length;
  return pairs + statements;
}

/* Storage ----------------------------------------------------------------- */

function isProgress(x: unknown): x is Progress {
  if (!x || typeof x !== "object") return false;
  const p = x as Progress;
  return (
    p.version === 1 &&
    Array.isArray(p.pairOrder) &&
    p.pairOrder.length === PAIRS.length &&
    Array.isArray(p.tieBreak) &&
    Array.isArray(p.statementOrder) &&
    typeof p.pairAnswers === "object" &&
    typeof p.statementAnswers === "object" &&
    typeof p.step === "number"
  );
}

export function loadProgress(): Progress | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return isProgress(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveProgress(progress: Progress) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Storage unavailable: progress lasts only while the page is open.
  }
}

export function clearProgress() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

/** The answers as sent to /api/colour-pie. */
export function submission(progress: Progress) {
  return {
    pairs: progress.pairOrder.map(({ id }) => ({
      id,
      picked: progress.pairAnswers[id],
    })),
    statements: chosenStatements(progress).map((s) => ({
      id: s.id,
      value: progress.statementAnswers[s.id]?.value ?? 0,
      text: progress.statementAnswers[s.id]?.text ?? "",
    })),
  };
}

/* The verdict --------------------------------------------------------------- */

export type ColourPieVerdict = {
  colours: Colour[];
  reasons: { colour: Colour; line: string }[];
  summary: string;
  confidence: "low" | "medium" | "high";
};

function isColour(x: unknown): x is Colour {
  return typeof x === "string" && (COLOURS as readonly string[]).includes(x);
}

function text(x: unknown, max: number) {
  return typeof x === "string" && x.trim() ? x.trim().slice(0, max) : null;
}

/** Checks the set_colour_pie tool input, including what the schema can't express. */
export function cleanVerdict(input: unknown): ColourPieVerdict | null {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>;
  const colours = Array.isArray(o.colours) ? o.colours : [];
  const reasons = Array.isArray(o.reasons) ? o.reasons : [];
  const summary = text(o.summary, 400);
  const confidence = ["low", "medium", "high"].includes(o.confidence as string)
    ? (o.confidence as ColourPieVerdict["confidence"])
    : null;

  if (colours.length < 1 || colours.length > 3 || !colours.every(isColour))
    return null;
  if (new Set(colours).size !== colours.length) return null;
  if (reasons.length !== colours.length || !summary || !confidence) return null;

  const cleanReasons = reasons.map((r, i) => {
    const rr = r as Record<string, unknown>;
    const line = text(rr?.line, 400);
    return rr?.colour === colours[i] && line
      ? { colour: colours[i] as Colour, line }
      : null;
  });
  if (cleanReasons.some((r) => !r)) return null;

  return {
    colours: colours as Colour[],
    reasons: cleanReasons as ColourPieVerdict["reasons"],
    summary,
    confidence,
  };
}

/** Reads a saved colour_pie value for the dashboard. */
export function readColourPie(value: unknown): ColourPieVerdict | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  return cleanVerdict({ ...v, confidence: v.confidence ?? "medium" });
}

export const SET_COLOUR_PIE_SCHEMA = {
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
        properties: {
          colour: { type: "string", enum: COLOURS },
          line: {
            type: "string",
            description: "One sentence giving the reason.",
          },
        },
        required: ["colour", "line"],
        additionalProperties: false,
      },
    },
    summary: { type: "string", description: "One sentence." },
    confidence: { type: "string", enum: ["low", "medium", "high"] },
  },
  required: ["colours", "reasons", "summary", "confidence"],
  additionalProperties: false,
} as const;
