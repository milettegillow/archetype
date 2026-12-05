"use server";

import { createClient } from "@/lib/supabase/server";
import { parseBigFiveInput, type BigFiveValue } from "@/lib/bigFive";
import { cleanExtraction } from "@/lib/extraction";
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
 * Typed results store { result } (or { name, result } for another test);
 * uploads also keep the test's name and the detail read from the file.
 */
export async function saveTestResult(input: unknown): Promise<SaveTestResult> {
  if (!input || typeof input !== "object")
    return { ok: false, reason: "invalid" };
  const raw = input as Record<string, unknown>;

  const test = raw.test as OtherTestId;
  if (!OTHER_TEST_IDS.includes(test)) return { ok: false, reason: "invalid" };

  const result = typeof raw.result === "string" ? raw.result.trim() : "";
  if (!result || result.length > 120) return { ok: false, reason: "invalid" };

  const uploadId = raw.uploadId;
  if (
    uploadId !== undefined &&
    (typeof uploadId !== "string" || !UUID.test(uploadId))
  ) {
    return { ok: false, reason: "invalid" };
  }

  let name: string | null = null;
  let system: string = test;
  if (test === "other") {
    name = typeof raw.name === "string" ? raw.name.trim() : "";
    const slug = slugify(name);
    if (!name || name.length > 80 || !slug)
      return { ok: false, reason: "invalid" };
    system = `other:${slug}`;
  }

  const { supabase, user } = await getUserClient();
  if (!user) return { ok: false, reason: "signed_out" };

  let value: Record<string, unknown> = name ? { name, result } : { result };

  if (uploadId) {
    const upload = await loadUpload(supabase, uploadId);
    if (!upload) return { ok: false, reason: "invalid" };
    const e = upload.extracted;
    if (e) {
      const details = test === "other" ? null : e[test];
      value = {
        ...value,
        ...(e.test_name ? { test_name: e.test_name } : {}),
        ...(details ? { details } : {}),
      };
    }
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
