import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { anthropic, isBillingError, MODEL } from "@/lib/anthropic";
import { COLOURS, SLIDERS, STATEMENTS } from "@/lib/colour-pie-bank";
import {
  chooseColours,
  clampAdjusted,
  rawStrengths,
} from "@/lib/colour-pie-score";
import {
  cleanToolVerdict,
  SET_COLOUR_PIE_SCHEMA,
  type ToolVerdict,
} from "@/lib/colourPie";
import { loadProfileContext } from "@/lib/profile-context";
import { createClient } from "@/lib/supabase/server";
import { checkUsage, logUsage } from "@/lib/usage";

export const maxDuration = 120;

const DAILY_LIMIT = 3;
const MAX_ATTEMPTS = 2;
const MAX_NOTE = 1000;

const SYSTEM_PROMPT = `You are Archetype's colour pie reader. You read people's values through the Magic: The Gathering colour pie. White seeks peace through order and fairness. Blue seeks perfection through knowledge. Black seeks power through opportunity and self-reliance. Red seeks freedom through action, passion and authenticity, which isn't the same as impulsiveness: a red person can be very deliberate about living on their own terms. Green seeks harmony through acceptance and belonging. Start from the raw strengths and adjust them by up to 20 points each where the free text, the overall pattern or the Big Five gives good reason, and say so in that colour's line. The free text is the user's own words and counts for a lot. British English, direct, warm and a bit wry. Each line can speak to the user as "you". No em dashes, no "certainly", no hedging. Never mention or infer health. This is a fun, non-clinical tool.`;

const SET_COLOUR_PIE_TOOL: Anthropic.Beta.BetaTool = {
  name: "set_colour_pie",
  description:
    "Record this person's final strength for each colour, one line per colour, a summary and your confidence.",
  input_schema:
    SET_COLOUR_PIE_SCHEMA as unknown as Anthropic.Beta.BetaTool.InputSchema,
  // Sonnet 5.5 rejects a forced tool_choice, so the call is requested with
  // "auto" and strict keeps the arguments schema-valid.
  strict: true,
};

const SLIDER_WORDS: Record<number, string> = {
  [-2]: "strongly the first",
  [-1]: "leaning to the first",
  0: "both equally",
  1: "leaning to the second",
  2: "strongly the second",
};

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

function isStep(x: unknown): x is number {
  return typeof x === "number" && Number.isInteger(x) && x >= -2 && x <= 2;
}

/** Checks the submitted answers against the question bank and expands them. */
function readAnswers(body: unknown) {
  if (!body || typeof body !== "object") return null;
  const { sliders, statements } = body as Record<string, unknown>;
  if (!Array.isArray(sliders) || sliders.length !== SLIDERS.length) return null;
  if (!Array.isArray(statements) || statements.length !== STATEMENTS.length)
    return null;

  const seenSliders = new Set<string>();
  const sliderAnswers = [];
  for (const raw of sliders) {
    const r = raw as { id?: unknown; value?: unknown };
    const question = SLIDERS.find((q) => q.id === r?.id);
    if (!question || seenSliders.has(question.id) || !isStep(r.value))
      return null;
    seenSliders.add(question.id);
    sliderAnswers.push({
      id: question.id,
      kind: question.kind,
      a: question.a,
      b: question.b,
      value: r.value,
    });
  }

  const seenStatements = new Set<string>();
  const statementAnswers = [];
  for (const raw of statements) {
    const r = raw as { id?: unknown; value?: unknown; text?: unknown };
    const statement = STATEMENTS.find((x) => x.id === r?.id);
    if (!statement || seenStatements.has(statement.id) || !isStep(r.value))
      return null;
    seenStatements.add(statement.id);
    statementAnswers.push({
      id: statement.id,
      colour: statement.colour,
      statement: statement.text,
      value: r.value,
      note: typeof r.text === "string" ? r.text.trim().slice(0, MAX_NOTE) : "",
    });
  }

  const raw = rawStrengths(
    sliderAnswers.map((q) => ({
      a: q.a.colour,
      b: q.b.colour,
      value: q.value,
    })),
    statementAnswers,
  );

  return { sliders: sliderAnswers, statements: statementAnswers, raw };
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

  // Everything else known about them, minus any earlier colour pie.
  const context = await loadProfileContext(supabase, user.id, {
    exclude: ["colour_pie"],
  });

  const userMessage = [
    'Sliders. Each asked "Which pulls you more?" between two options, on five steps: strongly the first, leaning to the first, both equally, leaning to the second, strongly the second.',
    ...answers.sliders.map(
      (q) =>
        `- (${q.kind}) first: "${q.a.text}" (${q.a.colour}); second: "${q.b.text}" (${q.b.colour}). Answer: ${SLIDER_WORDS[q.value]} (${q.value} on -2 to 2)`,
    ),
    "",
    "Statements, rated from -2 (disagree) to 2 (agree), with anything they added in their own words:",
    ...answers.statements.map(
      (s) =>
        `- (${s.colour}) "${s.statement}": ${s.value}${s.note ? `\n  They added: """${s.note}"""` : ""}`,
    ),
    "",
    `Raw strengths from these answers, 0 to 100: ${COLOURS.map((c) => `${c} ${answers.raw[c]}`).join(", ")}`,
    "",
    "Everything else we know about them:",
    context.text,
    "",
    "Call the set_colour_pie tool once with your reading.",
  ].join("\n");

  let verdict: ToolVerdict | null = null;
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
    verdict = cleanToolVerdict(call?.input);
  }

  if (!verdict) return fail(422, "failed");

  // Claude may move each strength by up to 20; the colours are chosen in code.
  const strengths = clampAdjusted(answers.raw, verdict.strengths);
  const colours = chooseColours(strengths);

  const { error } = await supabase.from("system_results").upsert(
    {
      user_id: user.id,
      system: "colour_pie",
      source: "chat",
      confidence: verdict.confidence,
      reasoning: verdict.summary,
      value: {
        colours,
        strengths,
        reasons: verdict.reasons,
        summary: verdict.summary,
        answers: {
          sliders: answers.sliders.map(({ id, kind, a, b, value }) => ({
            id,
            kind,
            a,
            b,
            value,
          })),
          statements: answers.statements,
          raw: answers.raw,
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

  return NextResponse.json({
    colours,
    strengths,
    reasons: verdict.reasons,
    summary: verdict.summary,
    confidence: verdict.confidence,
  });
}
