"use client";

import { COLOUR_PIE_ESSAY_URL } from "@/lib/theory";
import { OUT_OF_STEAM } from "@/lib/display";
import { useEffect, useRef, useState } from "react";
import {
  NOTE_LABEL,
  SCALE_HIGH,
  SCALE_LOW,
  SLIDER_PROMPT,
  SLIDERS,
  STATEMENTS,
  type SliderQuestion,
  type Statement,
} from "@/lib/colour-pie-bank";
import {
  answeredCount,
  clearProgress,
  isComplete,
  loadProgress,
  newProgress,
  saveProgress,
  sliderAt,
  statementAt,
  submission,
  TOTAL_STEPS,
  type Progress,
  type StatementAnswer,
} from "@/lib/colourPie";

const MESSAGES = {
  limit: "That's enough readings for today. Try again tomorrow.",
  steam: OUT_OF_STEAM,
  failed: "That didn't work. Try again.",
} as const;

const SCALE_TEXT: Record<number, string> = {
  [-2]: "Disagree",
  [-1]: "Slightly disagree",
  0: "Neither",
  1: "Slightly agree",
  2: "Agree",
};

type Props = {
  signedIn: boolean;
  /** Submit straight away, e.g. after coming back from sign-in. */
  autoSubmit?: boolean;
  onNeedSignIn: () => void;
  onDone: () => void;
  onClose: () => void;
};

export function ColourPieFlow({
  signedIn,
  autoSubmit = false,
  onNeedSignIn,
  onDone,
  onClose,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  const [progress, setProgress] = useState<Progress | null>(null);
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState<keyof typeof MESSAGES | null>(null);
  const autoSubmitted = useRef(false);

  // Open as a modal dialog, and load (or start) progress.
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

    const saved = loadProgress() ?? newProgress();
    saveProgress(saved);
    setProgress(saved);

    return () => {
      dialog.removeEventListener("close", handleClose);
      if (dialog.open) dialog.close();
    };
  }, []);

  function update(next: Progress) {
    saveProgress(next);
    setProgress(next);
  }

  async function submit(p: Progress) {
    if (!signedIn) {
      saveProgress(p);
      onNeedSignIn();
      return;
    }
    setReading(true);
    setMessage(null);
    try {
      const res = await fetch("/api/colour-pie", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(submission(p)),
      });
      if (res.status === 429) setMessage("limit");
      else if (res.status === 503) setMessage("steam");
      else if (!res.ok) setMessage("failed");
      else {
        clearProgress();
        onDone();
        return;
      }
    } catch {
      setMessage("failed");
    }
    setReading(false);
  }

  useEffect(() => {
    if (
      autoSubmit &&
      signedIn &&
      progress &&
      !autoSubmitted.current &&
      isComplete(progress)
    ) {
      autoSubmitted.current = true;
      void submit(progress);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSubmit, signedIn, progress]);

  if (!progress) {
    return <dialog ref={ref} className="colour-flow" aria-label="Colour pie" />;
  }

  const step = Math.min(progress.step, TOTAL_STEPS - 1);
  const answered = answeredCount(progress);

  function answerSlider(id: string, value: number) {
    if (!progress) return;
    update({
      ...progress,
      sliderAnswers: { ...progress.sliderAnswers, [id]: value },
      step: progress.step + 1,
    });
  }

  function answerStatement(
    statement: Statement,
    answer: StatementAnswer,
    last: boolean,
  ) {
    if (!progress) return;
    const next = {
      ...progress,
      statementAnswers: {
        ...progress.statementAnswers,
        [statement.id]: answer,
      },
      step: last ? progress.step : progress.step + 1,
    };
    update(next);
    if (last) void submit(next);
  }

  let screen: React.ReactNode;
  if (reading) {
    screen = (
      <p
        role="status"
        className="py-10 text-center font-display text-[24px] text-ink"
      >
        Reading your colours…
      </p>
    );
  } else if (step < SLIDERS.length) {
    const { question, swapped } = sliderAt(progress, step);
    screen = (
      <SliderScreen
        key={question.id}
        question={question}
        swapped={swapped}
        initial={progress.sliderAnswers[question.id]}
        onAnswer={(value) => answerSlider(question.id, value)}
      />
    );
  } else {
    const index = step - SLIDERS.length;
    const statement = statementAt(progress, index);
    screen = statement ? (
      <StatementScreen
        key={statement.id}
        statement={statement}
        initial={progress.statementAnswers[statement.id]}
        last={index === STATEMENTS.length - 1}
        onAnswer={(answer, last) => answerStatement(statement, answer, last)}
      />
    ) : null;
  }

  return (
    <dialog
      ref={ref}
      aria-label="Colour pie"
      className="colour-flow m-0 h-dvh max-h-none w-screen max-w-none bg-room/95 p-0 text-ink"
    >
      <div className="relative flex min-h-full items-center justify-center px-4 pt-24 pb-6 sm:p-6">
        <div className="absolute top-6 right-6 flex items-center gap-4">
          <a
            className="link-btn"
            href={COLOUR_PIE_ESSAY_URL}
            target="_blank"
            rel="noopener"
          >
            Read the theory
          </a>
          <button
            type="button"
            className="btn"
            onClick={() => ref.current?.close()}
          >
            Close
          </button>
        </div>

        <section className="panel w-full max-w-[640px] p-7">
          <span aria-hidden className="rivet left-2" />
          <span aria-hidden className="rivet right-2" />

          <ol aria-hidden className="mb-6 flex flex-wrap gap-2">
            {Array.from({ length: TOTAL_STEPS }, (_, i) => (
              <li
                key={i}
                className={`socket ${i < answered ? "socket-lit" : ""}`}
              />
            ))}
          </ol>

          {screen}

          {message ? (
            <p role="alert" className="mt-4">
              {MESSAGES[message]}
            </p>
          ) : null}

          {step > 0 && !reading ? (
            <div className="mt-6">
              <button
                type="button"
                className="link-btn"
                onClick={() => update({ ...progress, step: step - 1 })}
              >
                Back
              </button>
            </div>
          ) : null}
        </section>
      </div>
    </dialog>
  );
}

const PULL_STEPS = [-2, -1, 0, 1, 2];

/**
 * Five steps between two options, nothing picked to start. Values are shown
 * left to right, then stored relative to the question's a and b.
 */
function SliderScreen({
  question,
  swapped,
  initial,
  onAnswer,
}: {
  question: SliderQuestion;
  swapped: boolean;
  initial?: number;
  onAnswer: (value: number) => void;
}) {
  const left = swapped ? question.b : question.a;
  const right = swapped ? question.a : question.b;
  const toShown = (v: number) => (swapped ? -v : v);
  const [shown, setShown] = useState<number | null>(
    initial === undefined ? null : toShown(initial),
  );
  const headingId = `slider-${question.id}`;

  const stepLabel = (v: number) =>
    v === 0
      ? "Both equally"
      : `${Math.abs(v) === 2 ? "Strongly" : "Leaning"}: ${v < 0 ? left.text : right.text}`;

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (shown !== null) onAnswer(toShown(shown));
      }}
    >
      <h2 id={headingId} className="text-[28px] text-ink">
        {SLIDER_PROMPT}
      </h2>

      <div className="flex flex-col gap-4">
        <div aria-hidden className="grid grid-cols-2 gap-6">
          <p className="font-display text-[20px] leading-snug text-ink">
            {left.text}
          </p>
          <p className="text-right font-display text-[20px] leading-snug text-ink">
            {right.text}
          </p>
        </div>
        <div
          role="radiogroup"
          aria-labelledby={headingId}
          className="pull-scale"
        >
          {PULL_STEPS.map((v) => (
            <label key={v} className="pull-step">
              <input
                type="radio"
                name={headingId}
                value={v}
                checked={shown === v}
                onChange={() => setShown(v)}
                aria-label={stepLabel(v)}
                className="sr-only"
              />
              <span aria-hidden className="pull-dot" />
            </label>
          ))}
        </div>
      </div>

      <div>
        <button type="submit" className="btn" disabled={shown === null}>
          Next
        </button>
      </div>
    </form>
  );
}

function StatementScreen({
  statement,
  initial,
  last,
  onAnswer,
}: {
  statement: Statement;
  initial?: StatementAnswer;
  last: boolean;
  onAnswer: (answer: StatementAnswer, last: boolean) => void;
}) {
  const [value, setValue] = useState(initial?.value ?? 0);
  const [text, setText] = useState(initial?.text ?? "");
  const headingId = `statement-${statement.id}`;

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        onAnswer({ value, text: text.trim() }, last);
      }}
    >
      <h2 id={headingId} className="text-[26px] text-ink">
        {statement.text}
      </h2>

      <div className="flex flex-col gap-2">
        <input
          type="range"
          min={-2}
          max={2}
          step={1}
          value={value}
          aria-labelledby={headingId}
          aria-valuetext={SCALE_TEXT[value]}
          onChange={(e) => setValue(Number(e.target.value))}
          className="w-full accent-[#e0ac68]"
        />
        <div aria-hidden className="flex justify-between">
          <span>{SCALE_LOW}</span>
          <span>{SCALE_HIGH}</span>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor={`${headingId}-note`}>{NOTE_LABEL}</label>
        <textarea
          id={`${headingId}-note`}
          rows={3}
          maxLength={1000}
          className="field h-auto py-2"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </div>

      <div>
        <button type="submit" className="btn">
          {last ? "Read me" : "Next"}
        </button>
      </div>
    </form>
  );
}
