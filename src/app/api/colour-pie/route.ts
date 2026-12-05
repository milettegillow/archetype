import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { anthropic, isBillingError, MODEL } from "@/lib/anthropic";
import { BIG_FIVE_TRAITS, readBigFive } from "@/lib/bigFive";
import { COLOURS, PAIRS, STATEMENTS, type Colour } from "@/lib/colour-pie-bank";
import {
  cleanVerdict,
  SET_COLOUR_PIE_SCHEMA,
  type ColourPieVerdict,
} from "@/lib/colourPie";
import { createClient } from "@/lib/supabase/server";
import { checkUsage, logUsage } from "@/lib/usage";

export const maxDuration = 120;

const DAILY_LIMIT = 3;
const MAX_ATTEMPTS = 2;
const MAX_NOTE = 1000;

const SYSTEM_PROMPT = `You are Archetype's colour pie reader. You place people in the Magic: The Gathering colour pie by their values and how they see the world, never by surface traits. Give one or two colours, or three only if the evidence clearly supports a third. Order them by strength. Weigh the free text heavily, because it's the user's own words. Use the Big Five as supporting evidence where it's present (for example, high openness leans blue or red; high conscientiousness leans white or blue; low agreeableness leans black or red), but answers about values take priority. Write in British English, direct, warm and a bit wry. One line per colour, which can speak to the user as "you". No em dashes, no "certainly", no hedging. This is a fun, non-clinical tool.`;

const SET_COLOUR_PIE_TOOL: Anthropic.Beta.BetaTool = {
  name: "set_colour_pie",
  description:
    "Record this person's colours, strongest first, with one reason line per colour.",
  input_schema:
    SET_COLOUR_PIE_SCHEMA as unknown as Anthropic.Beta.BetaTool.InputSchema,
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

function isColour(x: unknown): x is Colour {
  return typeof x === "string" && (COLOURS as readonly string[]).includes(x);
}

/** Checks the submitted answers against the question bank and expands them. */
function readAnswers(body: unknown) {
  if (!body || typeof body !== "object") return null;
  const { pairs, statements } = body as Record<string, unknown>;
  if (!Array.isArray(pairs) || pairs.length !== PAIRS.length) return null;
  if (
    !Array.isArray(statements) ||
    statements.length < 1 ||
    statements.length > STATEMENTS.length
  ) {
    return null;
  }

  const seenPairs = new Set<string>();
  const pairAnswers = [];
  for (const p of pairs) {
    const pair = PAIRS.find((x) => x.id === (p as { id?: unknown })?.id);
    const picked = (p as { picked?: unknown })?.picked;
    if (!pair || seenPairs.has(pair.id) || !isColour(picked)) return null;
    if (!pair.options.some((o) => o.colour === picked)) return null;
    seenPairs.add(pair.id);
    pairAnswers.push({ id: pair.id, options: pair.options, picked });
  }

  const seenStatements = new Set<string>();
  const statementAnswers = [];
  for (const s of statements) {
    const raw = s as { id?: unknown; value?: unknown; text?: unknown };
    const statement = STATEMENTS.find((x) => x.id === raw?.id);
    const value = raw?.value;
    if (!statement || seenStatements.has(statement.id)) return null;
    if (
      typeof value !== "number" ||
      !Number.isInteger(value) ||
      value < -2 ||
      value > 2
    )
      return null;
    seenStatements.add(statement.id);
    statementAnswers.push({
      id: statement.id,
      colour: statement.colour,
      statement: statement.text,
      value,
      note:
        typeof raw.text === "string" ? raw.text.trim().slice(0, MAX_NOTE) : "",
    });
  }

  const tallies = Object.fromEntries(COLOURS.map((c) => [c, 0])) as Record<
    Colour,
    number
  >;
  for (const p of pairAnswers) tallies[p.picked] += 1;

  return { pairs: pairAnswers, statements: statementAnswers, tallies };
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail(401, "signed_out");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, "failed");
  }
  const answers = readAnswers(body);
  if (!answers) return fail(400, "failed");

  const usage = await checkUsage(user.id, "colour_pie", DAILY_LIMIT);
  if (usage === "error") return fail(500, "failed");
  if (usage === "limit") return fail(429, "limit");

  // Supporting evidence: Big Five and any other tests.
  const { data: rows } = await supabase
    .from("system_results")
    .select("system, value")
    .eq("user_id", user.id);
  const bigFive = readBigFive(
    rows?.find((r) => r.system === "big_five")?.value,
  );
  const otherTests = Object.fromEntries(
    (rows ?? [])
      .filter(
        (r) =>
          OTHER_TEST_SYSTEMS.has(r.system) || r.system.startsWith("other:"),
      )
      .map((r) => [r.system, r.value]),
  );

  const userMessage = [
    'Sight test. Each pair asked "Which matters more to you?":',
    ...answers.pairs.map(
      (p) =>
        `- ${p.options.map((o) => `"${o.text}" (${o.colour})`).join(" or ")}: picked ${p.picked}`,
    ),
    "",
    `Tallies: ${JSON.stringify(answers.tallies)}`,
    "",
    "Statements, rated from -2 (disagree) to 2 (agree), with anything they added in their own words:",
    ...answers.statements.map(
      (s) =>
        `- (${s.colour}) "${s.statement}": ${s.value}${s.note ? `\n  They added: """${s.note}"""` : ""}`,
    ),
    "",
    "Big Five, as percentages:",
    bigFive
      ? JSON.stringify(
          Object.fromEntries(
            BIG_FIVE_TRAITS.map(({ key }) => [key, bigFive[key]]),
          ),
        )
      : "Not given",
    "",
    "Other tests:",
    Object.keys(otherTests).length ? JSON.stringify(otherTests) : "None",
    "",
    "Call the set_colour_pie tool once with your reading.",
  ].join("\n");

  let verdict: ColourPieVerdict | null = null;
  let logged = false;

  for (let attempt = 0; attempt < MAX_ATTEMPTS && !verdict; attempt++) {
    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await anthropic.beta.messages.create({
        model: MODEL,
        max_tokens: 16000,
        system: SYSTEM_PROMPT,
        tools: [SET_COLOUR_PIE_TOOL],
        tool_choice: { type: "auto" },
        messages: [{ role: "user", content: userMessage }],
        // If the model declines, the API re-runs the request on a fallback model.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      });
    } catch (err) {
      if (isBillingError(err)) return fail(503, "out_of_steam");
      console.error("colour-pie: Anthropic request failed", err);
      return fail(502, "failed");
    }

    if (!logged) {
      await logUsage(user.id, "colour_pie");
      logged = true;
    }

    if (response.stop_reason === "refusal") break;
    const call = response.content.find(
      (b): b is Anthropic.Beta.BetaToolUseBlock =>
        b.type === "tool_use" && b.name === "set_colour_pie",
    );
    verdict = cleanVerdict(call?.input);
  }

  if (!verdict) return fail(422, "failed");

  const { error } = await supabase.from("system_results").upsert(
    {
      user_id: user.id,
      system: "colour_pie",
      source: "chat",
      confidence: verdict.confidence,
      reasoning: verdict.summary,
      value: {
        colours: verdict.colours,
        reasons: verdict.reasons,
        summary: verdict.summary,
        answers: {
          pairs: answers.pairs,
          statements: answers.statements,
        },
      },
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,system" },
  );
  if (error) {
    console.error("colour-pie: upsert failed", error);
    return fail(500, "failed");
  }

  return NextResponse.json(verdict);
}
