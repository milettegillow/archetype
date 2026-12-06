import { redirect } from "next/navigation";
import { checkCompletion } from "@/lib/completion";
import { CAST_KEY } from "@/lib/franchises";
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
    // "*" so a database without the newer profile columns still answers.
    supabase.from("profiles").select("*").eq("user_id", user.id).maybeSingle(),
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
      .select("franchise, results, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true }),
  ]);
  const completion = await checkCompletion(supabase, user.id);
  if (!completion.complete) redirect(`/?deck=${completion.missing}`);

  const deck = buildDeck({
    displayName: profile?.display_name ?? null,
    email: user.email ?? null,
    rows: rows ?? [],
    traits: traitsRow?.traits,
    matches: (matches ?? [])
      .filter((m) => m.franchise !== CAST_KEY)
      .map((m) => m.results),
    cast: matches?.find((m) => m.franchise === CAST_KEY)?.results,
    shortVersion: profile?.short_version ?? null,
    shortVersionAt: profile?.short_version_at ?? null,
  });

  return <Deck deck={deck} />;
}
