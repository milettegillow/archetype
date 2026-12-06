"use server";

import { createClient } from "@/lib/supabase/server";
import { checkCompletion, type Missing } from "@/lib/completion";
import { LLM_IMPORT_MAX } from "@/lib/llm-import";
import { parseBigFiveInput, type BigFiveValue } from "@/lib/bigFive";
import { readMessages } from "@/lib/chat";
import { cleanExtraction } from "@/lib/extraction";
import { isArguableSystem, validateSystemValue } from "@/lib/schemas";
import {
  cleanDetails,
  isScoredTest,
  shortFromDetails,
} from "@/lib/test-scores";
import { slugify, type OtherTestId } from "@/lib/tests";

export type SaveResult =
  | { ok: true; value: BigFiveValue }
  | { ok: false; reason: "signed_out" | "invalid" | "failed" };

export type SaveTestResult =
  { ok: true } | { ok: false; reason: "signed_out" | "invalid" | "failed" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OTHER_TEST_IDS: OtherTestId[] = [
  "mbti",
  "enneagram",
  "disc",
  "anatomy_of_love",
  "other",
];

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function getUserClient() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

/** Loads an upload's extracted data (row-level security keeps it to the owner). */
async function loadUpload(supabase: Supabase, uploadId: string) {
  const { data } = await supabase
    .from("uploads")
    .select("id, extracted")
    .eq("id", uploadId)
    .maybeSingle();
  return data
    ? { id: data.id as string, extracted: cleanExtraction(data.extracted) }
    : null;
}

async function markConfirmed(supabase: Supabase, uploadId: string) {
  await supabase.from("uploads").update({ confirmed: true }).eq("id", uploadId);
}

async function upsertResult(
  supabase: Supabase,
  userId: string,
  system: string,
  value: unknown,
  source: "typed" | "test_upload",
) {
  const { error } = await supabase.from("system_results").upsert(
    {
      user_id: userId,
      system,
      value,
      source,
      confidence: "high",
      reasoning: null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,system" },
  );
  if (error) console.error("system_results upsert failed", error);
  return !error;
}

export async function saveBigFive(
  input: unknown,
  uploadId?: string,
): Promise<SaveResult> {
  const value = parseBigFiveInput(input);
  if (!value) return { ok: false, reason: "invalid" };
  if (uploadId !== undefined && !UUID.test(uploadId))
    return { ok: false, reason: "invalid" };

  const { supabase, user } = await getUserClient();
  if (!user) return { ok: false, reason: "signed_out" };

  if (uploadId && !(await loadUpload(supabase, uploadId)))
    return { ok: false, reason: "invalid" };

  const saved = await upsertResult(
    supabase,
    user.id,
    "big_five",
    value,
    uploadId ? "test_upload" : "typed",
  );
  if (!saved) return { ok: false, reason: "failed" };

  if (uploadId) await markConfirmed(supabase, uploadId);
  return { ok: true, value };
}

/**
 * Saves a result for MBTI, Enneagram, DISC, Anatomy of Love or another test.
 * The four known tests store { result, details }, where details has the same
 * shape as the upload extraction; another test stores { name, result }.
 * Uploads also keep the test's name as read from the file.
 */
export async function saveTestResult(input: unknown): Promise<SaveTestResult> {
  if (!input || typeof input !== "object")
    return { ok: false, reason: "invalid" };
  const raw = input as Record<string, unknown>;

  const test = raw.test as OtherTestId;
  if (!OTHER_TEST_IDS.includes(test)) return { ok: false, reason: "invalid" };

  const uploadId = raw.uploadId;
  if (
    uploadId !== undefined &&
    (typeof uploadId !== "string" || !UUID.test(uploadId))
  ) {
    return { ok: false, reason: "invalid" };
  }

  let value: Record<string, unknown>;
  let system: string = test;
  if (isScoredTest(test)) {
    const details = cleanDetails(test, raw.details);
    if (!details) return { ok: false, reason: "invalid" };
    value = { result: shortFromDetails(test, details), details };
  } else {
    const result = typeof raw.result === "string" ? raw.result.trim() : "";
    if (!result || result.length > 120) return { ok: false, reason: "invalid" };
    const name = typeof raw.name === "string" ? raw.name.trim() : "";
    const slug = slugify(name);
    if (!name || name.length > 80 || !slug)
      return { ok: false, reason: "invalid" };
    system = `other:${slug}`;
    value = { name, result };
  }

  const { supabase, user } = await getUserClient();
  if (!user) return { ok: false, reason: "signed_out" };

  if (uploadId) {
    const upload = await loadUpload(supabase, uploadId);
    if (!upload) return { ok: false, reason: "invalid" };
    if (upload.extracted?.test_name)
      value = { ...value, test_name: upload.extracted.test_name };
  }

  const saved = await upsertResult(
    supabase,
    user.id,
    system,
    value,
    uploadId ? "test_upload" : "typed",
  );
  if (!saved) return { ok: false, reason: "failed" };

  if (uploadId) await markConfirmed(supabase, uploadId as string);
  return { ok: true };
}

/**
 * Accepts or declines a revision proposed in an "Argue your case" chat.
 * Accepting saves the new result as verified. Either way the card is resolved.
 */
export async function resolveRevision(
  input: unknown,
): Promise<{ ok: boolean }> {
  if (!input || typeof input !== "object") return { ok: false };
  const { system, messageId, accept } = input as Record<string, unknown>;
  if (
    !isArguableSystem(system) ||
    typeof messageId !== "string" ||
    typeof accept !== "boolean"
  ) {
    return { ok: false };
  }

  const { supabase, user } = await getUserClient();
  if (!user) return { ok: false };

  const { data: chat } = await supabase
    .from("chats")
    .select("messages")
    .eq("user_id", user.id)
    .eq("scope", system)
    .maybeSingle();
  const messages = readMessages(chat?.messages);
  const target = messages.find((m) => m.id === messageId);
  if (!target?.revision || target.revision.status !== "pending")
    return { ok: false };

  if (accept) {
    const value = validateSystemValue(system, target.revision.value);
    if (!value) return { ok: false };

    // Keep the colour pie's original answers alongside the new verdict.
    let stored: Record<string, unknown> = value;
    if (system === "colour_pie") {
      const { data: existing } = await supabase
        .from("system_results")
        .select("value")
        .eq("user_id", user.id)
        .eq("system", "colour_pie")
        .maybeSingle();
      const answers = (existing?.value as { answers?: unknown } | null)
        ?.answers;
      if (answers) stored = { ...value, answers };
    }

    const { error } = await supabase.from("system_results").upsert(
      {
        user_id: user.id,
        system,
        value: stored,
        source: "verified",
        confidence: "high",
        reasoning: target.revision.line,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,system" },
    );
    if (error) {
      console.error("resolveRevision: upsert failed", error);
      return { ok: false };
    }
  }

  const updated = messages.map((m) =>
    m.id === messageId && m.revision
      ? {
          ...m,
          revision: {
            ...m.revision,
            status: accept ? ("accepted" as const) : ("declined" as const),
          },
        }
      : m,
  );
  const { error } = await supabase
    .from("chats")
    .update({ messages: updated, updated_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .eq("scope", system);
  return { ok: !error };
}

/** Saves the reply pasted from another AI assistant as a low-confidence import. */
export async function saveLlmImport(input: unknown): Promise<{ ok: boolean }> {
  const raw = typeof input === "string" ? input.trim() : "";
  if (!raw || raw.length > LLM_IMPORT_MAX) return { ok: false };

  const { supabase, user } = await getUserClient();
  if (!user) return { ok: false };

  const { error } = await supabase.from("system_results").upsert(
    {
      user_id: user.id,
      system: "llm_import",
      value: { text: raw },
      source: "llm_import",
      confidence: "low",
      reasoning: null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,system" },
  );
  if (error) console.error("llm_import upsert failed", error);
  return { ok: !error };
}

/**
 * Checked by the deck lever before it opens the deck. Also sets
 * profiles.completed_at if the profile is complete and it's empty.
 */
export async function deckReadiness(): Promise<
  { ok: true } | { ok: false; missing: Missing | "signed_out" }
> {
  const { supabase, user } = await getUserClient();
  if (!user) return { ok: false, missing: "signed_out" };
  const { complete, missing } = await checkCompletion(supabase, user.id);
  return complete ? { ok: true } : { ok: false, missing: missing! };
}
