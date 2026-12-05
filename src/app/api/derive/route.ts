import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { anthropic, MODEL } from "@/lib/anthropic";
import { BIG_FIVE_TRAITS, readBigFive } from "@/lib/bigFive";
import { cleanProfile, SET_PROFILE_SCHEMA, type Profile } from "@/lib/profile";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 120;

const DAILY_LIMIT = 3;
const MAX_ATTEMPTS = 2;

const SYSTEM_PROMPT = `You are Archetype's reader. From someone's Big Five, their colour pie and any other tests, place them in each system below. Score on personality and values, never on surface details such as job, hobbies, gender or looks. The Big Five is the anchor: every placement should be defensible from it, with the colour pie as the clearest view of their values. Where the evidence is split, choose anyway and say so in the line. Alignment describes the person's own nature, not what any role demands of them. The six traits should be the six things that most define this person, drawn from the hard data, distinct from each other, each one word (for example will, curiosity, calm, freedom, detachment, energy). The spirit picks should be specific and surprising rather than the obvious answer, and still fit. Each line is one sentence, can speak to the user as "you", and gives the reason, not a description of the category. British English, direct, warm and a bit wry. No em dashes, no "certainly", no hedging words like "perhaps". Never mention or infer health. This is a fun, non-clinical tool.`;

const SET_PROFILE_TOOL: Anthropic.Beta.BetaTool = {
  name: "set_profile",
  description:
    "Record this person's placement in every system, their spirit picks and their six defining traits.",
  input_schema:
    SET_PROFILE_SCHEMA as unknown as Anthropic.Beta.BetaTool.InputSchema,
  // Sonnet 5.5 rejects a forced tool_choice, so the call is requested with
  // "auto" and strict keeps the arguments schema-valid.
  strict: true,
};

const OTHER_TEST_SYSTEMS = new Set([
  "mbti",
  "enneagram",
  "disc",
  "anatomy_of_love",
]);

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

function isBillingError(err: unknown) {
  return (
    err instanceof Anthropic.APIError &&
    (err.status === 402 || err.type === "billing_error")
  );
}

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail(401, "signed_out");

  const admin = createAdminClient();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error: countError } = await admin
    .from("usage_events")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("kind", "derive")
    .gte("created_at", since);
  if (countError) return fail(500, "failed");
  if ((count ?? 0) >= DAILY_LIMIT) return fail(429, "limit");

  // Inputs: Big Five, colour pie and any other tests.
  const { data: rows, error: rowsError } = await supabase
    .from("system_results")
    .select("system, value")
    .eq("user_id", user.id);
  if (rowsError || !rows) return fail(500, "failed");

  const bigFive = readBigFive(rows.find((r) => r.system === "big_five")?.value);
  const colourPie = rows.find((r) => r.system === "colour_pie")?.value;
  if (!bigFive || !colourPie) return fail(400, "missing_inputs");

  const otherTests = Object.fromEntries(
    rows
      .filter(
        (r) =>
          OTHER_TEST_SYSTEMS.has(r.system) || r.system.startsWith("other:"),
      )
      .map((r) => [r.system, r.value]),
  );

  const bigFiveScores = Object.fromEntries(
    BIG_FIVE_TRAITS.map(({ key }) => [key, bigFive[key]]),
  );
  const userMessage = [
    "Big Five, as percentages:",
    JSON.stringify(bigFiveScores, null, 2),
    "",
    "Colour pie:",
    JSON.stringify(colourPie, null, 2),
    "",
    "Other tests:",
    Object.keys(otherTests).length
      ? JSON.stringify(otherTests, null, 2)
      : "None",
    "",
    "Call the set_profile tool once with your reading.",
  ].join("\n");

  let profile: Profile | null = null;
  let logged = false;

  for (let attempt = 0; attempt < MAX_ATTEMPTS && !profile; attempt++) {
    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await anthropic.beta.messages.create({
        model: MODEL,
        max_tokens: 16000,
        system: SYSTEM_PROMPT,
        tools: [SET_PROFILE_TOOL],
        tool_choice: { type: "auto" },
        messages: [{ role: "user", content: userMessage }],
        // If the model declines, the API re-runs the request on a fallback model.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      });
    } catch (err) {
      if (isBillingError(err)) return fail(503, "out_of_steam");
      console.error("derive: Anthropic request failed", err);
      return fail(502, "failed");
    }

    if (!logged) {
      await admin
        .from("usage_events")
        .insert({ user_id: user.id, kind: "derive" });
      logged = true;
    }

    if (response.stop_reason === "refusal") break;
    const call = response.content.find(
      (b): b is Anthropic.Beta.BetaToolUseBlock =>
        b.type === "tool_use" && b.name === "set_profile",
    );
    profile = cleanProfile(call?.input);
  }

  if (!profile) return fail(422, "failed");

  // Save. Row-level security applies: these all use the user's session.
  const now = new Date().toISOString();
  const confidence = profile.confidence;
  const { line: houseLine, ...house } = profile.house;
  const { line: elementLine, ...element } = profile.element;
  const { line: alignmentLine, ...alignment } = profile.alignment;
  const { line: temperamentLine, ...temperament } = profile.temperament;
  const { line: animalLine, ...animal } = profile.animal;
  const { line: dogLine, ...dog } = profile.dog;
  const { line: creatureLine, ...creature } = profile.creature;

  const results = [
    ["house", house, houseLine],
    ["element", element, elementLine],
    ["alignment", alignment, alignmentLine],
    ["temperament", temperament, temperamentLine],
    ["animal", animal, animalLine],
    ["dog", dog, dogLine],
    ["creature", creature, creatureLine],
  ].map(([system, value, reasoning]) => ({
    user_id: user.id,
    system,
    value,
    source: "derived",
    confidence,
    reasoning,
    updated_at: now,
  }));

  const { error: resultsError } = await supabase
    .from("system_results")
    .upsert(results, { onConflict: "user_id,system" });
  if (resultsError) {
    console.error("derive: system_results upsert failed", resultsError);
    return fail(500, "failed");
  }

  const { error: traitsError } = await supabase
    .from("traits")
    .upsert(
      { user_id: user.id, traits: profile.traits, derived_at: now },
      { onConflict: "user_id" },
    );
  if (traitsError) {
    console.error("derive: traits upsert failed", traitsError);
    return fail(500, "failed");
  }

  const { data: existingProfile } = await supabase
    .from("profiles")
    .select("completed_at")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!existingProfile) {
    await supabase
      .from("profiles")
      .insert({ user_id: user.id, completed_at: now });
  } else if (!existingProfile.completed_at) {
    await supabase
      .from("profiles")
      .update({ completed_at: now })
      .eq("user_id", user.id);
  }

  return NextResponse.json({ ok: true });
}
