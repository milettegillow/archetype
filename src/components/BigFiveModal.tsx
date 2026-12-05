"use client";

import { useState, type FormEvent } from "react";
import { Modal } from "@/components/Modal";
import {
  BIG_FIVE_TRAITS,
  isValidScore,
  scaleMax,
  type BigFiveScale,
  type BigFiveTrait,
  type BigFiveValue,
} from "@/lib/bigFive";

type FormProps = {
  initial: BigFiveValue | null;
  saving: boolean;
  /** One plain line shown above the buttons, e.g. after a failed save. */
  message: string | null;
  onSave: (value: BigFiveValue) => void;
  onCancel: () => void;
  cancelLabel?: string;
};

type Fields = Record<BigFiveTrait, string>;

function toFields(initial: BigFiveValue | null): Fields {
  return Object.fromEntries(
    BIG_FIVE_TRAITS.map(({ key }) => [
      key,
      initial ? String(initial[key]) : "",
    ]),
  ) as Fields;
}

export function BigFiveForm({
  initial,
  saving,
  message,
  onSave,
  onCancel,
  cancelLabel = "Cancel",
}: FormProps) {
  const [scale, setScale] = useState<BigFiveScale>(
    initial?.scale ?? "percentile",
  );
  const [fields, setFields] = useState<Fields>(() => toFields(initial));
  const [invalid, setInvalid] = useState<
    Partial<Record<BigFiveTrait, boolean>>
  >({});
  const max = scaleMax(scale);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const nextInvalid: Partial<Record<BigFiveTrait, boolean>> = {};
    const value = { scale } as BigFiveValue;
    for (const { key } of BIG_FIVE_TRAITS) {
      const raw = fields[key].trim();
      const n = raw === "" ? NaN : Number(raw);
      if (isValidScore(n, scale)) value[key] = n;
      else nextInvalid[key] = true;
    }
    setInvalid(nextInvalid);
    if (Object.keys(nextInvalid).length === 0) onSave(value);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      <fieldset className="flex flex-wrap gap-x-6 gap-y-2">
        <legend className="mb-2">Scale</legend>
        {(
          [
            ["percentile", "Percentile"],
            ["out_of_120", "Score out of 120"],
          ] as const
        ).map(([id, label]) => (
          <label key={id} className="flex cursor-pointer items-center gap-2">
            <input
              type="radio"
              name="bigfive-scale"
              value={id}
              checked={scale === id}
              onChange={() => setScale(id)}
              className="h-5 w-5 accent-[#e0ac68]"
            />
            {label}
          </label>
        ))}
      </fieldset>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {BIG_FIVE_TRAITS.map(({ key, label }) => {
          const id = `bigfive-${key}`;
          return (
            <div key={key} className="flex flex-col gap-1">
              <label htmlFor={id}>{label}</label>
              <input
                id={id}
                type="number"
                inputMode="decimal"
                min={0}
                max={max}
                step="any"
                className="field"
                value={fields[key]}
                aria-invalid={invalid[key] ? true : undefined}
                aria-describedby={invalid[key] ? `${id}-error` : undefined}
                onChange={(e) =>
                  setFields((f) => ({ ...f, [key]: e.target.value }))
                }
              />
              {invalid[key] ? (
                <p id={`${id}-error`} className="text-bronze">
                  Enter a number from 0 to {max}.
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      {message ? <p role="alert">{message}</p> : null}

      <div className="flex gap-3">
        <button type="submit" className="btn" disabled={saving}>
          Save
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          {cancelLabel}
        </button>
      </div>
    </form>
  );
}

type ModalProps = {
  initial: BigFiveValue | null;
  saving: boolean;
  failed: boolean;
  onSave: (value: BigFiveValue) => void;
  onClose: () => void;
};

export function BigFiveModal({
  initial,
  saving,
  failed,
  onSave,
  onClose,
}: ModalProps) {
  return (
    <Modal title="Your Big Five scores" onClose={onClose}>
      <BigFiveForm
        initial={initial}
        saving={saving}
        message={failed ? "That didn't save. Try again." : null}
        onSave={onSave}
        onCancel={onClose}
      />
    </Modal>
  );
}
