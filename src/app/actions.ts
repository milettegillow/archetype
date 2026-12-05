"use server";

import { createClient } from "@/lib/supabase/server";
import { parseBigFive, type BigFiveValue } from "@/lib/bigFive";

export type SaveResult =
  | { ok: true; value: BigFiveValue }
  | { ok: false; reason: "signed_out" | "invalid" | "failed" };

export async function saveBigFive(input: unknown): Promise<SaveResult> {
  const value = parseBigFive(input);
  if (!value) return { ok: false, reason: "invalid" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, reason: "signed_out" };

  const { error } = await supabase.from("system_results").upsert(
    {
      user_id: user.id,
      system: "big_five",
      value,
      source: "typed",
      confidence: "high",
      reasoning: null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,system" },
  );

  if (error) {
    console.error("saveBigFive failed", error);
    return { ok: false, reason: "failed" };
  }
  return { ok: true, value };
}
