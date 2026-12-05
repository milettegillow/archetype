import {
  COLOURS,
  SLIDERS,
  STATEMENTS,
  type Colour,
  type SliderQuestion,
  type Statement,
} from "@/lib/colour-pie-bank";
import type { Strengths } from "@/lib/colour-pie-score";
import { validateColourPie, type ColourPieValue } from "@/lib/schemas";

export const TOTAL_STEPS = SLIDERS.length + STATEMENTS.length; // 30
const STORAGE_KEY = "archetype:colour-pie-v2";

export type StatementAnswer = { value: number; text: string };

/** Everything needed to resume. Random choices are made once and stored. */
export type Progress = {
  version: 2;
  /** Slider ids in the order asked, and whether b shows on the left. */
  sliderOrder: { id: string; swapped: boolean }[];
  statementOrder: string[];
  /** Keyed by slider id, from -2 (strongly a) to 2 (strongly b), whatever side a was shown on. */
  sliderAnswers: Record<string, number>;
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
    version: 2,
    sliderOrder: shuffle(SLIDERS).map((q) => ({
      id: q.id,
      swapped: Math.random() < 0.5,
    })),
    statementOrder: shuffle(STATEMENTS).map((s) => s.id),
    sliderAnswers: {},
    statementAnswers: {},
    step: 0,
  };
}

export function sliderAt(progress: Progress, index: number) {
  const { id, swapped } = progress.sliderOrder[index];
  const question = SLIDERS.find((q) => q.id === id) as SliderQuestion;
  return { question, swapped };
}

export function statementAt(progress: Progress, index: number) {
  const id = progress.statementOrder[index];
  return STATEMENTS.find((s) => s.id === id) as Statement;
}

export function answeredCount(progress: Progress) {
  return (
    Object.keys(progress.sliderAnswers).length +
    Object.keys(progress.statementAnswers).length
  );
}

export function isComplete(progress: Progress) {
  return (
    SLIDERS.every((q) => progress.sliderAnswers[q.id] !== undefined) &&
    STATEMENTS.every((s) => progress.statementAnswers[s.id])
  );
}

/* Storage ----------------------------------------------------------------- */

function isProgress(x: unknown): x is Progress {
  if (!x || typeof x !== "object") return false;
  const p = x as Progress;
  return (
    p.version === 2 &&
    Array.isArray(p.sliderOrder) &&
    p.sliderOrder.length === SLIDERS.length &&
    p.sliderOrder.every((o) => SLIDERS.some((q) => q.id === o?.id)) &&
    Array.isArray(p.statementOrder) &&
    p.statementOrder.length === STATEMENTS.length &&
    p.statementOrder.every((id) => STATEMENTS.some((s) => s.id === id)) &&
    !!p.sliderAnswers &&
    typeof p.sliderAnswers === "object" &&
    !!p.statementAnswers &&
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
    sliders: progress.sliderOrder.map(({ id, swapped }) => ({
      id,
      swapped,
      value: progress.sliderAnswers[id],
    })),
    statements: progress.statementOrder.map((id) => ({
      id,
      value: progress.statementAnswers[id]?.value ?? 0,
      text: progress.statementAnswers[id]?.text ?? "",
    })),
  };
}

/* The verdict --------------------------------------------------------------- */

export type Confidence = "low" | "medium" | "high";

export type ColourPieVerdict = ColourPieValue & { confidence: Confidence };

const strengthProps = Object.fromEntries(
  COLOURS.map((c) => [c, { type: "number", description: "0 to 100." }]),
);
const reasonProps = Object.fromEntries(
  COLOURS.map((c) => [
    c,
    {
      type: "string",
      description: "One line on why this colour is strong or weak for them.",
    },
  ]),
);

/** Tool input for set_colour_pie. */
export const SET_COLOUR_PIE_SCHEMA = {
  type: "object",
  properties: {
    strengths: {
      type: "object",
      properties: strengthProps,
      required: [...COLOURS],
      additionalProperties: false,
    },
    reasons: {
      type: "object",
      properties: reasonProps,
      required: [...COLOURS],
      additionalProperties: false,
    },
    summary: { type: "string", description: "One sentence." },
    confidence: { type: "string", enum: ["low", "medium", "high"] },
  },
  required: ["strengths", "reasons", "summary", "confidence"],
  additionalProperties: false,
} as const;

export type ToolVerdict = {
  strengths: Strengths;
  reasons: Record<Colour, string>;
  summary: string;
  confidence: Confidence;
};

/** Checks the set_colour_pie tool input. Strengths are clamped later. */
export function cleanToolVerdict(input: unknown): ToolVerdict | null {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>;
  const s = o.strengths as Record<string, unknown> | null;
  const r = o.reasons as Record<string, unknown> | null;
  if (!s || typeof s !== "object" || !r || typeof r !== "object") return null;
  const strengths = {} as Strengths;
  const reasons = {} as Record<Colour, string>;
  for (const c of COLOURS) {
    const n = s[c];
    const line = typeof r[c] === "string" ? (r[c] as string).trim() : "";
    if (typeof n !== "number" || !Number.isFinite(n) || !line) return null;
    strengths[c] = n;
    reasons[c] = line.slice(0, 400);
  }
  const summary =
    typeof o.summary === "string" ? o.summary.trim().slice(0, 400) : "";
  const confidence = o.confidence as Confidence;
  if (!summary || !["low", "medium", "high"].includes(confidence)) return null;
  return { strengths, reasons, summary, confidence };
}

/** Reads a saved colour_pie value for the dashboard, old or new shape. */
export function readColourPie(value: unknown): ColourPieValue | null {
  return validateColourPie(value);
}
