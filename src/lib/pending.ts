import type { BigFiveValue } from "@/lib/bigFive";
import type { TestId } from "@/lib/tests";

const KEY = "archetype:pending";

export type PendingInput =
  | { system: "big_five"; value: BigFiveValue }
  /** Reopen the upload modal for this test once they are signed in. */
  | { system: "open_upload"; test: TestId }
  /** Submit the finished colour pie flow once they are signed in. */
  | { system: "colour_pie_submit" }
  /** Reopen "Ask your AI" once they are signed in. */
  | { system: "open_ask_ai" };

export function readPending(): PendingInput | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as PendingInput) : null;
  } catch {
    return null;
  }
}

export function writePending(input: PendingInput) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(input));
  } catch {
    // Storage unavailable: the input is lost if they leave, but sign-in still works.
  }
}

export function clearPending() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
