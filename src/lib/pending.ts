import type { BigFiveValue } from "@/lib/bigFive";

const KEY = "archetype:pending";

export type PendingInput = { system: "big_five"; value: BigFiveValue };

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
