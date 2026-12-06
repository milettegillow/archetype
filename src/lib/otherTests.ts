import { shortOther, shortResult } from "@/lib/test-scores";

export const OTHER_TESTS = [
  { system: "mbti", name: "MBTI" },
  { system: "enneagram", name: "Enneagram" },
  { system: "disc", name: "DISC" },
  { system: "anatomy_of_love", name: "Anatomy of Love" },
] as const;

export type OtherTestSystem = (typeof OTHER_TESTS)[number]["system"];

/**
 * Saved results keyed by test system, as short results ("ENTP", "8, 5"), with
 * the stored values for the drawer; plus the most recent "other:" test.
 */
export type OtherResults = {
  known: Partial<Record<OtherTestSystem, string>>;
  values: Partial<Record<OtherTestSystem, unknown>>;
  other: { name: string; result: string | null; updatedAt: string } | null;
};

export const EMPTY_OTHER_RESULTS: OtherResults = {
  known: {},
  values: {},
  other: null,
};

const RESULT_FIELDS = ["result", "type", "code", "label", "name", "value"];

/** Pulls a short display string ("ENTP", "7w8", "DI", "Explorer") out of a stored value. */
export function summariseResult(value: unknown): string | null {
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number") return String(value);
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    for (const field of RESULT_FIELDS) {
      const v = obj[field];
      if (typeof v === "string" && v.trim()) return v.trim();
    }
  }
  return null;
}

function otherTestName(system: string, value: unknown): string {
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    for (const field of ["name", "test_name", "testName", "test"]) {
      const v = obj[field];
      if (typeof v === "string" && v.trim()) return v.trim();
    }
  }
  return system.slice("other:".length).trim() || "Other";
}

type Row = { system: string; value: unknown; updated_at?: string | null };

export function collectOtherResults(rows: Row[]): OtherResults {
  const results: OtherResults = { known: {}, values: {}, other: null };
  for (const row of rows) {
    const known = OTHER_TESTS.find((t) => t.system === row.system);
    if (known) {
      const summary = shortResult(known.system, row.value);
      if (summary) {
        results.known[known.system] = summary;
        results.values[known.system] = row.value;
      }
    } else if (row.system.startsWith("other:")) {
      const updatedAt = row.updated_at ?? "";
      if (!results.other || updatedAt > results.other.updatedAt) {
        const result = summariseResult(row.value);
        results.other = {
          name: otherTestName(row.system, row.value),
          result: result ? shortOther(result) : null,
          updatedAt,
        };
      }
    }
  }
  return results;
}
