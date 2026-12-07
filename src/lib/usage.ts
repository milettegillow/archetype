import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type UsageKind =
  | "extract"
  | "derive"
  | "colour_pie"
  | "argue"
  | "match"
  | "cast"
  | "short_version"
  | "image";

/**
 * Checks a per-user cap over the last 24 hours. Uses the service role so users
 * can't clear their own usage rows.
 */
export async function checkUsage(
  userId: string,
  kind: UsageKind,
  limit: number,
): Promise<"ok" | "limit" | "error"> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error } = await createAdminClient()
    .from("usage_events")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("kind", kind)
    .gte("created_at", since);
  if (error) return "error";
  return (count ?? 0) >= limit ? "limit" : "ok";
}

export async function logUsage(userId: string, kind: UsageKind) {
  const { error } = await createAdminClient()
    .from("usage_events")
    .insert({ user_id: userId, kind });
  if (error) console.error("usage_events insert failed", error);
}
