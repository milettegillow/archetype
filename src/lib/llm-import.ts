export const LLM_IMPORT_MAX = 6000;

export const LLM_IMPORT_PROMPT =
  "Based on everything you know about me from our past conversations, describe my personality for a profiling tool. Cover how I think and make decisions, what I value most, how I am with people, what drives me, and anything that seems contradictory about me. Then give your best guess, with one line of reasoning each, for: my Big Five (high, medium or low for each), MBTI type, Enneagram type, Hogwarts house, Avatar element, D&D alignment and Magic: The Gathering colours. Be honest rather than flattering. Leave out anything about my health. Keep it under 400 words.";

export function readLlmImport(value: unknown): string {
  return value &&
    typeof value === "object" &&
    typeof (value as { text?: unknown }).text === "string"
    ? (value as { text: string }).text
    : "";
}
