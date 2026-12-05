import { redirect } from "next/navigation";
import { Deck } from "@/components/Deck";
import { buildDeck } from "@/lib/deck";
import { createClient } from "@/lib/supabase/server";

// Renders per request for the signed-in user, with no static shell to show first.
export const instant = false;

export default async function DeckPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const [
    { data: profile },
    { data: rows },
    { data: traitsRow },
    { data: matches },
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name, completed_at, short_version, short_version_at")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("system_results")
      .select("system, value, reasoning, updated_at")
      .eq("user_id", user.id),
    supabase
      .from("traits")
      .select("traits")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("matches")
      .select("results, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true }),
  ]);
  if (!profile?.completed_at) redirect("/");

  const deck = buildDeck({
    displayName: profile.display_name ?? null,
    email: user.email ?? null,
    rows: rows ?? [],
    traits: traitsRow?.traits,
    matches: (matches ?? []).map((m) => m.results),
    shortVersion: profile.short_version ?? null,
    shortVersionAt: profile.short_version_at ?? null,
  });

  return <Deck deck={deck} />;
}
