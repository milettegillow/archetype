export type RevisionStatus = "pending" | "accepted" | "declined";

export type Revision = {
  value: Record<string, unknown>;
  line: string;
  why: string;
  status: RevisionStatus;
};

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  at: string;
  revision?: Revision;
};

export const ARGUE_MESSAGE_MAX = 2000;
export const ARGUE_PER_SYSTEM = 10;

export function readMessages(x: unknown): ChatMessage[] {
  if (!Array.isArray(x)) return [];
  return x.filter(
    (m): m is ChatMessage =>
      !!m &&
      typeof m === "object" &&
      typeof (m as ChatMessage).id === "string" &&
      ((m as ChatMessage).role === "user" ||
        (m as ChatMessage).role === "assistant") &&
      typeof (m as ChatMessage).text === "string",
  );
}
