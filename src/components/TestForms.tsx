"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { parsePercentText } from "@/lib/bigFive";
import {
  cleanDiscStyle,
  cleanEnneagramMain,
  cleanMbtiType,
  DISC_STYLES,
  ENNEAGRAM_TYPES,
  LOVE_MAX,
  LOVE_STYLES,
  MBTI_SCALES,
  type EnneagramDetails,
  type MbtiDetails,
  type ScoredTest,
  type Scores,
  type StyleDetails,
  type TestDetails,
} from "@/lib/test-scores";

type Props<T extends ScoredTest> = {
  test: T;
  initial: TestDetails[T] | null;
  busy: boolean;
  /** One plain line shown above the buttons, e.g. after a failed save. */
  message?: ReactNode;
  onSave: (details: TestDetails[T]) => void;
  /** A second button, e.g. "Try another file". Left out under the drop zone. */
  secondary?: { label: string; onClick: () => void };
};

/** The typed form for MBTI, Enneagram, DISC or Anatomy of Love. */
export function ScoredTestForm<T extends ScoredTest>(props: Props<T>) {
  switch (props.test) {
    case "mbti":
      return <MbtiForm {...(props as unknown as Props<"mbti">)} />;
    case "enneagram":
      return <EnneagramForm {...(props as unknown as Props<"enneagram">)} />;
    case "disc":
      return <DiscForm {...(props as unknown as Props<"disc">)} />;
    default:
      return <LoveForm {...(props as unknown as Props<"anatomy_of_love">)} />;
  }
}

/* Shared parts -------------------------------------------------------------- */

type Fields = Record<string, string>;

function toFields(keys: readonly string[], scores: Scores | null): Fields {
  return Object.fromEntries(
    keys.map((k) => [k, scores && k in scores ? String(scores[k]) : ""]),
  );
}

/** Reads optional score fields. Null for a field that's filled in but out of range. */
function readScores(
  fields: Fields,
  max = 100,
): { scores: Scores; bad: string[] } {
  const scores: Scores = {};
  const bad: string[] = [];
  for (const [k, text] of Object.entries(fields)) {
    if (!text.trim()) continue;
    const n = parsePercentText(text);
    if (n === null || n > max) bad.push(k);
    else scores[k] = n;
  }
  return { scores, bad };
}

function ScoreField({
  id,
  label,
  value,
  invalid,
  unit = "%",
  max = 100,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  invalid: boolean;
  unit?: string;
  max?: number;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id}>{label}</label>
      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          maxLength={4}
          className={`field ${unit === "%" ? "pr-9" : "pr-14"}`}
          value={value}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={invalid ? `${id}-error` : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
        <span
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink"
        >
          {unit}
        </span>
      </div>
      {invalid ? (
        <p id={`${id}-error`} className="text-ink">
          Enter a number from 0 to {max}
        </p>
      ) : null}
    </div>
  );
}

function TextField({
  id,
  label,
  value,
  invalid,
  error,
  maxLength,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  invalid: boolean;
  error: string;
  maxLength: number;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="field"
        autoComplete="off"
        maxLength={maxLength}
        value={value}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={invalid ? `${id}-error` : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {invalid ? (
        <p id={`${id}-error`} className="text-ink">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** A small set of radio buttons drawn as a two- or three-way switch. */
function Choice<V extends string>({
  name,
  legend,
  options,
  value,
  onChange,
}: {
  name: string;
  legend: string;
  options: { value: V; label: string }[];
  value: V;
  onChange: (v: V) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1">{legend}</legend>
      <div className="choice-group">
        {options.map((o) => (
          <label key={o.value} className="choice">
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Buttons({
  busy,
  message,
  problem,
  secondary,
}: {
  busy: boolean;
  message?: ReactNode;
  problem: string | null;
  secondary?: Props<ScoredTest>["secondary"];
}) {
  return (
    <>
      {problem ? <p role="alert">{problem}</p> : null}
      {message}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className="btn" disabled={busy}>
          Save
        </button>
        {secondary ? (
          <button type="button" className="btn" onClick={secondary.onClick}>
            {secondary.label}
          </button>
        ) : null}
      </div>
    </>
  );
}

const GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3";

/* MBTI ---------------------------------------------------------------------- */

type Identity = "none" | "A" | "T";

function MbtiForm({
  initial,
  busy,
  message,
  onSave,
  secondary,
}: Props<"mbti">) {
  const start = initial as MbtiDetails | null;
  const [type, setType] = useState(start?.type.slice(0, 4) ?? "");
  const [identity, setIdentity] = useState<Identity>(
    (start?.type.split("-")[1] as Identity | undefined) ?? "none",
  );
  const [fields, setFields] = useState(() =>
    toFields(MBTI_SCALES, start?.scales ?? null),
  );
  const [bad, setBad] = useState<string[]>([]);
  const [badType, setBadType] = useState(false);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const typed = type.trim().toUpperCase();
    // A suffix typed into the box wins over the switch.
    const full = cleanMbtiType(
      /-/.test(typed) || identity === "none" ? typed : `${typed}-${identity}`,
    );
    const { scores, bad: nextBad } = readScores(fields);
    setBadType(!full);
    setBad(nextBad);
    if (!full || nextBad.length) return;
    onSave({ type: full, scales: Object.keys(scores).length ? scores : null });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField
          id="mbti-type"
          label="Type"
          value={type}
          maxLength={6}
          invalid={badType}
          error="Enter one of the 16 types, such as ENTP"
          onChange={(v) => setType(v.toUpperCase())}
        />
        <Choice
          name="mbti-identity"
          legend="Assertive or turbulent"
          value={identity}
          onChange={setIdentity}
          options={[
            { value: "none", label: "None" },
            { value: "A", label: "-A" },
            { value: "T", label: "-T" },
          ]}
        />
      </div>
      <div className={GRID}>
        {MBTI_SCALES.map((k) => (
          <ScoreField
            key={k}
            id={`mbti-${k}`}
            label={k}
            value={fields[k]}
            invalid={bad.includes(k)}
            onChange={(v) => setFields((f) => ({ ...f, [k]: v }))}
          />
        ))}
      </div>
      <Buttons
        busy={busy}
        message={message}
        problem={null}
        secondary={secondary}
      />
    </form>
  );
}

/* Enneagram ----------------------------------------------------------------- */

function EnneagramForm({
  initial,
  busy,
  message,
  onSave,
  secondary,
}: Props<"enneagram">) {
  const start = initial as EnneagramDetails | null;
  const [fields, setFields] = useState(() =>
    toFields(ENNEAGRAM_TYPES, start?.scores ?? null),
  );
  const [main, setMain] = useState(
    start ? (start.wing ?? String(start.type)) : "",
  );
  const [bad, setBad] = useState<string[]>([]);
  const [badMain, setBadMain] = useState(false);
  const [empty, setEmpty] = useState(false);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { scores, bad: nextBad } = readScores(fields);
    const parsed = main.trim() ? cleanEnneagramMain(main) : null;
    const hasScores = Object.keys(scores).length > 0;
    setBad(nextBad);
    setBadMain(Boolean(main.trim()) && !parsed);
    setEmpty(!hasScores && !main.trim());
    if (nextBad.length || (main.trim() && !parsed) || (!hasScores && !parsed))
      return;
    const top = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
    const mainType = parsed ?? { type: Number(top[0]), wing: null };
    onSave({ ...mainType, scores: hasScores ? scores : null });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-3">
        {ENNEAGRAM_TYPES.map((k) => (
          <ScoreField
            key={k}
            id={`enneagram-${k}`}
            label={`Type ${k}`}
            value={fields[k]}
            invalid={bad.includes(k)}
            onChange={(v) => setFields((f) => ({ ...f, [k]: v }))}
          />
        ))}
      </div>
      <TextField
        id="enneagram-main"
        label="Main type and wing"
        value={main}
        maxLength={8}
        invalid={badMain}
        error="Enter a type, such as 8 or 8w7"
        onChange={setMain}
      />
      <Buttons
        busy={busy}
        message={message}
        problem={empty ? "Add your scores or your main type." : null}
        secondary={secondary}
      />
    </form>
  );
}

/* DISC ---------------------------------------------------------------------- */

function DiscForm({
  initial,
  busy,
  message,
  onSave,
  secondary,
}: Props<"disc">) {
  const start = initial as StyleDetails | null;
  const [fields, setFields] = useState(() =>
    toFields(
      DISC_STYLES.map((s) => s.letter),
      start?.scores ?? null,
    ),
  );
  // With scores, the main style comes from them, so the box starts empty.
  const [main, setMain] = useState(
    start && !start.scores ? `${start.primary}${start.secondary ?? ""}` : "",
  );
  const [bad, setBad] = useState<string[]>([]);
  const [badMain, setBadMain] = useState(false);
  const [empty, setEmpty] = useState(false);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { scores, bad: nextBad } = readScores(fields);
    const parsed = main.trim() ? cleanDiscStyle(main) : null;
    const hasScores = Object.keys(scores).length > 0;
    setBad(nextBad);
    setBadMain(Boolean(main.trim()) && !parsed);
    setEmpty(!hasScores && !main.trim());
    if (nextBad.length || (main.trim() && !parsed) || (!hasScores && !parsed))
      return;
    const top = Object.entries(scores)
      .sort((a, b) => b[1] - a[1])
      .map(([k]) => k);
    const [primary, secondaryLetter] = parsed ?? [top[0], top[1] ?? null];
    onSave({
      primary,
      secondary: secondaryLetter,
      scores: hasScores ? scores : null,
    });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        {DISC_STYLES.map(({ letter, label }) => (
          <ScoreField
            key={letter}
            id={`disc-${letter}`}
            label={label}
            value={fields[letter]}
            invalid={bad.includes(letter)}
            onChange={(v) => setFields((f) => ({ ...f, [letter]: v }))}
          />
        ))}
      </div>
      <TextField
        id="disc-main"
        label="Main style"
        value={main}
        maxLength={4}
        invalid={badMain}
        error="Enter one or two of D, I, S and C, such as DI"
        onChange={(v) => setMain(v.toUpperCase())}
      />
      <Buttons
        busy={busy}
        message={message}
        problem={empty ? "Add your scores or your main style." : null}
        secondary={secondary}
      />
    </form>
  );
}

/* Anatomy of Love ----------------------------------------------------------- */

type LoveScale = "42" | "percent";

function LoveForm({
  initial,
  busy,
  message,
  onSave,
  secondary,
}: Props<"anatomy_of_love">) {
  const start = initial as StyleDetails | null;
  const [scale, setScale] = useState<LoveScale>("42");
  // Stored as percentages; shown out of 42 to start with, as the test reports it.
  const [fields, setFields] = useState(() =>
    Object.fromEntries(
      LOVE_STYLES.map((k) => {
        const p = start?.scores?.[k];
        return [
          k,
          p === undefined ? "" : String(Math.round((p * LOVE_MAX) / 100)),
        ];
      }),
    ),
  );
  const [bad, setBad] = useState<string[]>([]);
  const [empty, setEmpty] = useState(false);
  const max = scale === "42" ? LOVE_MAX : 100;

  function changeScale(next: LoveScale) {
    if (next === scale) return;
    // Convert what's there so switching doesn't change the scores.
    setFields((f) =>
      Object.fromEntries(
        Object.entries(f).map(([k, text]) => {
          const n = parsePercentText(text);
          if (n === null) return [k, text];
          const converted =
            next === "percent" ? (n * 100) / LOVE_MAX : (n * LOVE_MAX) / 100;
          return [k, String(Math.round(converted))];
        }),
      ),
    );
    setBad([]);
    setScale(next);
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { scores, bad: nextBad } = readScores(fields, max);
    const hasScores = Object.keys(scores).length > 0;
    setBad(nextBad);
    setEmpty(!hasScores && !nextBad.length);
    if (nextBad.length || !hasScores) return;
    const percent: Scores = Object.fromEntries(
      Object.entries(scores).map(([k, n]) => [
        k,
        scale === "42" ? Math.round((n * 100) / LOVE_MAX) : n,
      ]),
    );
    const top = Object.entries(percent)
      .sort((a, b) => b[1] - a[1])
      .map(([k]) => k);
    onSave({ primary: top[0], secondary: top[1] ?? null, scores: percent });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Choice
        name="love-scale"
        legend="Scores"
        value={scale}
        onChange={changeScale}
        options={[
          { value: "42", label: "Out of 42" },
          { value: "percent", label: "%" },
        ]}
      />
      <div className="grid grid-cols-2 gap-3">
        {LOVE_STYLES.map((k) => (
          <ScoreField
            key={k}
            id={`love-${k}`}
            label={k}
            value={fields[k]}
            unit={scale === "42" ? "/ 42" : "%"}
            max={max}
            invalid={bad.includes(k)}
            onChange={(v) => setFields((f) => ({ ...f, [k]: v }))}
          />
        ))}
      </div>
      <Buttons
        busy={busy}
        message={message}
        problem={empty ? "Add your scores." : null}
        secondary={secondary}
      />
    </form>
  );
}
