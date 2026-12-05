"use client";

import { useState, type FormEvent } from "react";
import { Modal } from "@/components/Modal";
import {
  BIG_FIVE_TRAITS,
  parsePercentText,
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
      initial ? String(Math.round(initial[key])) : "",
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
  const [fields, setFields] = useState<Fields>(() => toFields(initial));
  const [invalid, setInvalid] = useState<
    Partial<Record<BigFiveTrait, boolean>>
  >({});

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const nextInvalid: Partial<Record<BigFiveTrait, boolean>> = {};
    const value = { scale: "percent" } as BigFiveValue;
    for (const { key } of BIG_FIVE_TRAITS) {
      const n = parsePercentText(fields[key]);
      if (n === null) nextInvalid[key] = true;
      else value[key] = n;
    }
    setInvalid(nextInvalid);
    if (Object.keys(nextInvalid).length === 0) onSave(value);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {BIG_FIVE_TRAITS.map(({ key, label }) => {
          const id = `bigfive-${key}`;
          return (
            <div key={key} className="flex flex-col gap-1">
              <label htmlFor={id}>{label}</label>
              <div className="relative">
                <input
                  id={id}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="off"
                  maxLength={4}
                  className="field pr-9"
                  value={fields[key]}
                  aria-invalid={invalid[key] ? true : undefined}
                  aria-describedby={invalid[key] ? `${id}-error` : undefined}
                  onChange={(e) =>
                    setFields((f) => ({ ...f, [key]: e.target.value }))
                  }
                />
                <span
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-muted"
                >
                  %
                </span>
              </div>
              {invalid[key] ? (
                <p id={`${id}-error`} className="text-ink">
                  Enter a number from 0 to 100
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
