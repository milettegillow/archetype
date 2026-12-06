import Anthropic from "@anthropic-ai/sdk";
import { checkCompletion } from "@/lib/completion";
import { NextResponse } from "next/server";
import { anthropic, isBillingError, MODEL } from "@/lib/anthropic";
import { loadProfileContext } from "@/lib/profile-context";
import { text } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";
import { isShortVersionStale, SHORT_VERSION_MAX_WORDS } from "@/lib/deck";
import { checkUsage, logUsage } from "@/lib/usage";

export const maxDuration = 60;

const DAILY_LIMIT = 5;
const MAX_ATTEMPTS = 2;

const SYSTEM_PROMPT = `You are Archetype's reader, writing the last slide of someone's personality deck: the short version of who they are. Draw it from every result and trait below, weighing test data above any AI assistant's guess. Write it to them as "you", in plain sentences, at most ${SHORT_VERSION_MAX_WORDS} words. Say what drives them, how they come across and the tension that makes them interesting. No lists, no system names, no headings. British English, direct, warm and a bit wry. No em dashes, no "certainly", no hedging words like "perhaps". Never mention or infer health. This is a fun, non-clinical tool. Call the set_short_version tool once with the text.`;

const SET_SHORT_VERSION_TOOL: Anthropic.Beta.BetaTool = {
  name: "set_short_version",
  description: "Record the short version of who this person is.",
  input_schema: {
    type: "object",
    properties: {
      text: {
        type: "string",
        description: `At most ${SHORT_VERSION_MAX_WORDS} words.`,
      },
    },
    required: ["text"],
    additionalProperties: false,
  },
  // Sonnet 5.5 rejects a forced tool_choice, so the call is requested with
  // "auto" and strict keeps the arguments schema-valid.
  strict: true,
};

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

function wordCount(s: string) {
  return s.split(/\s+/).filter(Boolean).length;
}

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail(401, "signed_out");

  if (!(await checkCompletion(supabase, user.id)).complete)
    return fail(403, "incomplete");
  const [{ data: profile }, context] = await Promise.all([
    // "*" so a database without the short_version columns still answers.
    supabase.from("profiles").select("*").eq("user_id", user.id).maybeSingle(),
    loadProfileContext(supabase, user.id),
  ]);

  // Still fresh: return it without calling Claude.
  if (
    profile.short_version &&
    !isShortVersionStale(profile.short_version_at, context.rows)
  ) {
    return NextResponse.json({ text: profile.short_version });
  }

  const usage = await checkUsage(user.id, "short_version", DAILY_LIMIT);
  if (usage === "error") return fail(500, "failed");
  if (usage === "limit") return fail(429, "limit");

  let shortVersion: string | null = null;
  let logged = false;
  for (let attempt = 0; attempt < MAX_ATTEMPTS && !shortVersion; attempt++) {
    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await anthropic.beta.messages.create({
        model: MODEL,
        max_tokens: 4000,
        system: SYSTEM_PROMPT,
        tools: [SET_SHORT_VERSION_TOOL],
        tool_choice: { type: "auto" },
        messages: [{ role: "user", content: context.text }],
        // If the model declines, the API re-runs the request on a fallback model.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      });
    } catch (err) {
      if (isBillingError(err)) return fail(503, "out_of_steam");
      console.error("short-version: Anthropic request failed", err);
      return fail(502, "failed");
    }
    if (!logged) {
      await logUsage(user.id, "short_version");
      logged = true;
    }
    if (response.stop_reason === "refusal") break;
    const call = response.content.find(
      (b): b is Anthropic.Beta.BetaToolUseBlock =>
        b.type === "tool_use" && b.name === "set_short_version",
    );
    const candidate = text((call?.input as { text?: unknown })?.text, 1200);
    if (candidate && wordCount(candidate) <= SHORT_VERSION_MAX_WORDS)
      shortVersion = candidate;
  }
  if (!shortVersion) return fail(422, "failed");

  const { error } = await supabase
    .from("profiles")
    .update({
      short_version: shortVersion,
      short_version_at: new Date().toISOString(),
    })
    .eq("user_id", user.id);
  if (error) console.error("short-version: save failed", error);

  return NextResponse.json({ text: shortVersion });
}
