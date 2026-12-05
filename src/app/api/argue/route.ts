import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { anthropic, isBillingError, MODEL } from "@/lib/anthropic";
import {
  ARGUE_MESSAGE_MAX,
  ARGUE_PER_SYSTEM,
  readMessages,
  type ChatMessage,
  type Revision,
} from "@/lib/chat";
import { resultLabel, secondaryLabel, SYSTEM_TITLES } from "@/lib/display";
import { loadProfileContext } from "@/lib/profile-context";
import {
  isArguableSystem,
  SYSTEM_SCHEMAS,
  text,
  validateSystemValue,
  type ArguableSystem,
} from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";
import { checkUsage, logUsage } from "@/lib/usage";

export const maxDuration = 60;

const DAILY_LIMIT = 40;

const SYSTEM_PROMPT = `You are Archetype's reader, now in a debate about one result. Take the user's argument seriously, but hold your ground when the evidence disagrees, and say which evidence. Ask at most one question at a time. If they make a good case, or the evidence supports a change, call propose_revision with the new result. Keep replies to three sentences or fewer. British English, direct, warm and a bit wry. No em dashes, no "certainly", no "great question". Never mention or infer health. This is a fun, non-clinical tool.`;

function proposeRevisionTool(system: ArguableSystem): Anthropic.Beta.BetaTool {
  return {
    name: "propose_revision",
    description: `Propose a new ${SYSTEM_TITLES[system].toLowerCase()} result for the user to accept or keep their current one.`,
    input_schema: {
      type: "object",
      properties: {
        value: SYSTEM_SCHEMAS[system],
        line: {
          type: "string",
          description: "One sentence giving the reason for the new result.",
        },
        why: {
          type: "string",
          description: "One sentence on what changed your mind.",
        },
      },
      required: ["value", "line", "why"],
      additionalProperties: false,
    } as unknown as Anthropic.Beta.BetaTool.InputSchema,
    strict: true,
  };
}

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

/** Flattens the saved chat into alternating text turns for Claude. */
function toClaudeMessages(history: ChatMessage[], system: ArguableSystem) {
  const turns: Anthropic.Beta.BetaMessageParam[] = [];
  for (const m of history) {
    let content = m.text;
    if (m.revision) {
      const r = m.revision;
      const outcome =
        r.status === "accepted"
          ? "They accepted it."
          : r.status === "declined"
            ? "They kept theirs."
            : "They haven't answered yet.";
      content += `${content ? "\n" : ""}[You proposed ${resultLabel(system, r.value)}: ${r.line} ${outcome}]`;
    }
    if (!content) continue;
    const last = turns[turns.length - 1];
    if (last && last.role === m.role)
      last.content = `${last.content as string}\n\n${content}`;
    else turns.push({ role: m.role, content });
  }
  return turns;
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail(401, "signed_out");

  let body: { system?: unknown; message?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail(400, "failed");
  }
  const system = body.system;
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (
    !isArguableSystem(system) ||
    !message ||
    message.length > ARGUE_MESSAGE_MAX
  ) {
    return fail(400, "failed");
  }

  const { data: chat } = await supabase
    .from("chats")
    .select("messages")
    .eq("user_id", user.id)
    .eq("scope", system)
    .maybeSingle();
  const history = readMessages(chat?.messages);
  if (history.filter((m) => m.role === "user").length >= ARGUE_PER_SYSTEM)
    return fail(429, "limit");

  const usage = await checkUsage(user.id, "argue", DAILY_LIMIT);
  if (usage === "error") return fail(500, "failed");
  if (usage === "limit") return fail(429, "limit");

  const context = await loadProfileContext(supabase, user.id);
  const current = context.rows.find((r) => r.system === system);
  if (!current) return fail(400, "failed");

  const secondary = secondaryLabel(system, current.value);
  const systemPrompt = [
    SYSTEM_PROMPT,
    "",
    "Everything we know about this person:",
    context.text,
    "",
    `The result being argued: ${SYSTEM_TITLES[system]}: ${resultLabel(system, current.value)}${secondary ? ` (${secondary})` : ""}.`,
    `Its stored value: ${JSON.stringify(current.value && typeof current.value === "object" ? { ...(current.value as object), answers: undefined } : current.value)}`,
    current.reasoning ? `The reason given: ${current.reasoning}` : "",
  ].join("\n");

  const userMessage: ChatMessage = {
    id: crypto.randomUUID(),
    role: "user",
    text: message,
    at: new Date().toISOString(),
  };

  let response: Anthropic.Beta.BetaMessage;
  try {
    response = await anthropic.beta.messages.create({
      model: MODEL,
      max_tokens: 8000,
      system: systemPrompt,
      tools: [proposeRevisionTool(system)],
      tool_choice: { type: "auto" },
      messages: toClaudeMessages([...history, userMessage], system),
      // If the model declines, the API re-runs the request on a fallback model.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
  } catch (err) {
    if (isBillingError(err)) return fail(503, "out_of_steam");
    console.error("argue: Anthropic request failed", err);
    return fail(502, "failed");
  }
  await logUsage(user.id, "argue");

  if (response.stop_reason === "refusal") return fail(422, "failed");

  const replyText = response.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();

  let revision: Revision | undefined;
  const call = response.content.find(
    (b): b is Anthropic.Beta.BetaToolUseBlock =>
      b.type === "tool_use" && b.name === "propose_revision",
  );
  if (call) {
    const input = call.input as {
      value?: unknown;
      line?: unknown;
      why?: unknown;
    };
    const value = validateSystemValue(system, input.value);
    const line = text(input.line, 400);
    if (value && line) {
      revision = {
        value,
        line,
        why: text(input.why, 400) ?? "",
        status: "pending",
      };
    }
  }

  if (!replyText && !revision) return fail(422, "failed");

  const reply: ChatMessage = {
    id: crypto.randomUUID(),
    role: "assistant",
    text: replyText,
    at: new Date().toISOString(),
    ...(revision ? { revision } : {}),
  };

  const { error } = await supabase.from("chats").upsert(
    {
      user_id: user.id,
      scope: system,
      messages: [...history, userMessage, reply],
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,scope" },
  );
  if (error) {
    console.error("argue: chat save failed", error);
    return fail(500, "failed");
  }

  return NextResponse.json({ messages: [userMessage, reply] });
}
