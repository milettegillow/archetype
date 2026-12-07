"use client";

import { PortholeWindow } from "@/components/instruments";
import { isTileSystem, ResultTile } from "@/components/ResultTile";
import { COLOUR_HEX, COLOUR_NAMES, COLOURS } from "@/lib/colour-pie-bank";
import { validateColourPie } from "@/lib/schemas";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { BigFiveDetail, ColourPieTheory } from "@/components/Theory";
import { SystemOptions } from "@/components/SystemOptions";
import { SYSTEM_INTROS } from "@/lib/system-info";
import {
  scoreBars,
  shortResult,
  TEST_INTROS,
  type ScoredTest,
} from "@/lib/test-scores";
import { TEST_NAMES } from "@/lib/tests";
import type { BigFiveValue } from "@/lib/bigFive";
import { resolveRevision } from "@/app/actions";
import { ARGUE_MESSAGE_MAX, readMessages, type ChatMessage } from "@/lib/chat";
import {
  OUT_OF_STEAM,
  resultLabel,
  secondaryLabel,
  spiritImageUrl,
  SYSTEM_TITLES,
} from "@/lib/display";
import { capitalise, type Trait } from "@/lib/profile";
import type { ArguableSystem } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/client";

export type DrawerTarget =
  | {
      kind: "system";
      system: ArguableSystem;
      value: unknown;
      reasoning: string | null;
    }
  | { kind: "trait"; trait: Trait }
  | {
      kind: "big_five";
      value: BigFiveValue | null;
      /** The Big Five buttons, shown when there are no scores yet. */
      actions?: ReactNode;
    }
  | {
      kind: "test";
      test: ScoredTest;
      /** The stored result. */
      value: unknown;
      /** Edit and upload buttons. */
      actions?: ReactNode;
    };

const ERRORS = {
  limit: "That's enough arguing for now.",
  steam: OUT_OF_STEAM,
  failed: "That didn't send. Try again.",
} as const;

type Props = {
  target: DrawerTarget;
  /** Needed for systems, which load their chat. Null when signed out. */
  userId: string | null;
  /** Sent once as the first message when the drawer opens. */
  autoMessage?: string | null;
  onResultChanged: () => void;
  onClose: () => void;
};

export function ResultDrawer({
  target,
  userId,
  autoMessage = null,
  onResultChanged,
  onClose,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    // A close event can arrive late, after the dialog has been reopened
    // (React runs effects twice in development); ignore it then.
    const handleClose = () => {
      if (!dialog.open) onCloseRef.current();
    };
    dialog.addEventListener("close", handleClose);
    return () => {
      dialog.removeEventListener("close", handleClose);
      if (dialog.open) dialog.close();
    };
  }, []);

  const title =
    target.kind === "trait"
      ? "Six defining traits"
      : target.kind === "big_five"
        ? "Big Five"
        : target.kind === "test"
          ? TEST_NAMES[target.test]
          : SYSTEM_TITLES[target.system];

  return (
    <dialog
      ref={ref}
      aria-labelledby="drawer-title"
      className="drawer m-0 ml-auto h-dvh max-h-none w-full max-w-none bg-transparent p-0 text-ink md:w-[440px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) ref.current?.close();
      }}
    >
      <div className="panel flex h-full flex-col gap-4 overflow-y-auto rounded-none p-6 sm:rounded-l-[14px]">
        <span aria-hidden className="rivet left-2" />
        <span aria-hidden className="rivet right-2" />
        <div className="flex items-start justify-between gap-4">
          <h2 id="drawer-title" className="text-[24px] text-ink">
            {title}
          </h2>
          <button
            type="button"
            className="btn"
            onClick={() => ref.current?.close()}
          >
            Close
          </button>
        </div>

        {target.kind === "trait" ? (
          <div className="flex flex-col gap-3">
            <p className="font-display text-[36px] leading-tight font-medium text-bronze">
              {capitalise(target.trait.name)}
            </p>
            <p>{target.trait.definition}</p>
            <p>{target.trait.evidence}</p>
          </div>
        ) : target.kind === "big_five" ? (
          <BigFiveDetail value={target.value} actions={target.actions} />
        ) : target.kind === "test" ? (
          <TestDetail
            test={target.test}
            value={target.value}
            actions={target.actions}
          />
        ) : userId ? (
          <SystemDetail
            system={target.system}
            value={target.value}
            reasoning={target.reasoning}
            userId={userId}
            autoMessage={autoMessage}
            onResultChanged={onResultChanged}
          />
        ) : null}
      </div>
    </dialog>
  );
}

/** A saved test: its short result, what the test is, then every score. */
function TestDetail({
  test,
  value,
  actions,
}: {
  test: ScoredTest;
  value: unknown;
  actions?: ReactNode;
}) {
  const short = shortResult(test, value);
  const bars = scoreBars(test, value);
  return (
    <div className="flex flex-col gap-4">
      {short ? (
        <p className="font-display text-[36px] leading-tight font-medium text-bronze">
          {short}
        </p>
      ) : null}
      <p>{TEST_INTROS[test]}</p>
      {bars.length ? (
        <dl className="flex flex-col gap-2">
          {bars.map((b) => (
            <div
              key={b.label}
              className="grid grid-cols-[minmax(0,9.5rem)_1fr_3rem] items-center gap-3"
            >
              <dt>{b.label}</dt>
              <dd aria-hidden className="strength-track">
                <span
                  className="strength-fill"
                  style={{ width: `${b.value}%` }}
                />
              </dd>
              <dd className="text-right tabular-nums">{b.value}%</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {actions}
    </div>
  );
}

function SystemDetail({
  system,
  value,
  reasoning,
  userId,
  autoMessage,
  onResultChanged,
}: {
  system: ArguableSystem;
  value: unknown;
  reasoning: string | null;
  userId: string;
  autoMessage: string | null;
  onResultChanged: () => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<keyof typeof ERRORS | null>(null);
  const autoSent = useRef(false);
  const secondary = secondaryLabel(system, value);
  const pie = system === "colour_pie" ? validateColourPie(value) : null;
  const reasons = pie?.reasons ?? null;
  const strengths = pie?.strengths ?? null;

  useEffect(() => {
    let cancelled = false;
    createClient()
      .from("chats")
      .select("messages")
      .eq("user_id", userId)
      .eq("scope", system)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setMessages(readMessages(data?.messages));
      });
    return () => {
      cancelled = true;
    };
  }, [system, userId]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/argue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ system, message }),
      });
      if (res.status === 429) setError("limit");
      else if (res.status === 503) setError("steam");
      else if (!res.ok) setError("failed");
      else {
        const data = (await res.json()) as { messages: ChatMessage[] };
        setMessages((m) => [...(m ?? []), ...data.messages]);
        setDraft("");
      }
    } catch {
      setError("failed");
    } finally {
      setSending(false);
    }
  }

  useEffect(() => {
    if (autoMessage && messages && !autoSent.current) {
      autoSent.current = true;
      void send(autoMessage);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoMessage, messages]);

  async function resolve(messageId: string, accept: boolean) {
    const result = await resolveRevision({ system, messageId, accept });
    if (!result.ok) {
      setError("failed");
      return;
    }
    setMessages((ms) =>
      (ms ?? []).map((m) =>
        m.id === messageId && m.revision
          ? {
              ...m,
              revision: {
                ...m.revision,
                status: accept ? "accepted" : "declined",
              },
            }
          : m,
      ),
    );
    if (accept) onResultChanged();
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void send(draft);
  }

  return (
    <div className="flex flex-col gap-4">
      {isTileSystem(system) ? <p>{SYSTEM_INTROS[system]}</p> : null}
      <div className="flex items-center gap-4">
        {isTileSystem(system) ? (
          <ResultTile system={system} value={value} className="h-24 w-24" />
        ) : system === "animal" || system === "dog" || system === "creature" ? (
          <PortholeWindow
            lit
            image={spiritImageUrl(value)}
            className="h-28 w-28"
          />
        ) : null}
        <div className="flex min-w-0 flex-col gap-1">
          <p className="font-display text-[36px] leading-tight font-medium text-bronze">
            {resultLabel(system, value)}
          </p>
          {secondary ? <p>{secondary}</p> : null}
        </div>
      </div>
      {!pie && reasoning ? <p>{reasoning}</p> : null}
      {strengths ? (
        <dl className="flex flex-col gap-2">
          {COLOURS.map((c) => (
            <div
              key={c}
              className="grid grid-cols-[64px_1fr_32px] items-center gap-3"
            >
              <dt>{COLOUR_NAMES[c]}</dt>
              <dd aria-hidden className="strength-track">
                <span
                  className="strength-fill"
                  style={{ width: `${strengths[c]}%` }}
                />
              </dd>
              <dd className="text-right tabular-nums">{strengths[c]}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {reasons?.length ? (
        <ul className="flex flex-col gap-3">
          {reasons.map((r) => (
            <li key={r.colour} className="flex flex-col gap-1">
              <h3 className="flex items-center gap-2 font-display text-[18px] leading-snug font-medium text-ink">
                <span
                  aria-hidden
                  className="socket"
                  style={{
                    background: COLOUR_HEX[r.colour],
                    borderColor: COLOUR_HEX[r.colour],
                  }}
                />
                {COLOUR_NAMES[r.colour]}
              </h3>
              <p>{r.line}</p>
            </li>
          ))}
        </ul>
      ) : null}

      {system === "colour_pie" ? (
        <ColourPieTheory chosen={pie?.colours ?? []} />
      ) : null}
      {isTileSystem(system) ? (
        <SystemOptions system={system} value={value} />
      ) : null}

      <section
        aria-labelledby="argue-title"
        className="mt-2 flex flex-col gap-3 border-t border-bronze-deep pt-4"
      >
        <h3 id="argue-title" className="text-[22px] text-ink">
          Argue your case
        </h3>

        <ol className="flex flex-col gap-3" aria-live="polite">
          {(messages ?? []).map((m) => (
            <li
              key={m.id}
              className={
                m.role === "user" ? "flex justify-end" : "flex flex-col gap-2"
              }
            >
              {m.text ? (
                <p
                  className={
                    m.role === "user"
                      ? "well max-w-[85%] rounded-[10px] px-3 py-2"
                      : ""
                  }
                >
                  {m.text}
                </p>
              ) : null}
              {m.revision ? (
                <div className="well flex flex-col gap-2 rounded-[10px] p-4">
                  <p className="font-display text-[22px] font-medium text-bronze">
                    {resultLabel(system, m.revision.value)}
                  </p>
                  {secondaryLabel(system, m.revision.value) ? (
                    <p>{secondaryLabel(system, m.revision.value)}</p>
                  ) : null}
                  <p>{m.revision.line}</p>
                  {m.revision.status === "pending" ? (
                    <div className="flex gap-3 pt-1">
                      <button
                        type="button"
                        className="btn"
                        onClick={() => resolve(m.id, true)}
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => resolve(m.id, false)}
                      >
                        Keep mine
                      </button>
                    </div>
                  ) : (
                    <p className="text-ink">
                      {m.revision.status === "accepted"
                        ? "Accepted"
                        : "Kept yours"}
                    </p>
                  )}
                </div>
              ) : null}
            </li>
          ))}
          {sending ? <li className="text-ink">…</li> : null}
        </ol>

        <form onSubmit={handleSubmit} className="flex flex-col gap-2">
          <label htmlFor="argue-message" className="sr-only">
            Argue your case
          </label>
          <textarea
            id="argue-message"
            rows={3}
            maxLength={ARGUE_MESSAGE_MAX}
            className="field"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                void send(draft);
              }
            }}
          />
          {error ? <p role="alert">{ERRORS[error]}</p> : null}
          <div>
            <button
              type="submit"
              className="btn"
              disabled={sending || !draft.trim()}
            >
              Send
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
