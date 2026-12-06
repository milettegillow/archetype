import "server-only";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** What's still needed before the deck, characters and cast open. */
export type Missing = "big_five" | "colour_pie" | "reading";

/**
 * A profile is complete once it has a Big Five, a colour pie and a traits
 * row, whatever profiles.completed_at says. When it's complete and
 * completed_at is empty (or the profiles row is missing), this sets it.
 */
export async function checkCompletion(
  supabase: Supabase,
  userId: string,
): Promise<{ complete: boolean; missing: Missing | null }> {
  const [{ data: rows }, { data: traitsRow }] = await Promise.all([
    supabase
      .from("system_results")
      .select("system")
      .eq("user_id", userId)
      .in("system", ["big_five", "colour_pie"]),
    supabase
      .from("traits")
      .select("traits")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);
  const has = new Set((rows ?? []).map((r) => r.system as string));
  const hasTraits =
    Array.isArray(traitsRow?.traits) && traitsRow.traits.length > 0;

  const missing: Missing | null = !has.has("big_five")
    ? "big_five"
    : !has.has("colour_pie")
      ? "colour_pie"
      : !hasTraits
        ? "reading"
        : null;
  if (missing) return { complete: false, missing };

  const { data: profile } = await supabase
    .from("profiles")
    .select("completed_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (!profile?.completed_at) {
    const { error } = await supabase
      .from("profiles")
      .upsert(
        { user_id: userId, completed_at: new Date().toISOString() },
        { onConflict: "user_id" },
      );
    if (error) console.error("completion: setting completed_at failed", error);
  }
  return { complete: true, missing: null };
}
