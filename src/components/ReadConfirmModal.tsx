"use client";

import { Modal } from "@/components/Modal";

export type ReadInput = {
  key: string;
  name: string;
  /** What's saved, shown on the right. Null when nothing is saved yet. */
  saved: string | null;
  /** Opens the place to add it. Missing for inputs that can't be added here. */
  onAdd?: () => void;
};

type Props = {
  inputs: ReadInput[];
  onRead: () => void;
  onClose: () => void;
};

/** Shown before a reading: what will be read, and a chance to add more first. */
export function ReadConfirmModal({ inputs, onRead, onClose }: Props) {
  const allIn = inputs.every((i) => i.saved);

  return (
    <Modal title="Ready for your reading?" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p>
          {allIn
            ? "Everything's in. Ready when you are."
            : "I'll read everything you've added so far. The more tests you add, the sharper the reading."}
        </p>
        <ul className="flex flex-col">
          {inputs.map((input) => (
            <li
              key={input.key}
              className="flex min-h-10 items-center gap-3 border-b border-bronze-deep py-1 last:border-b-0"
            >
              <span
                aria-hidden
                className={`socket ${input.saved ? "socket-lit" : ""}`}
              />
              <span className="flex-1 text-ink">{input.name}</span>
              {input.saved ? (
                <span className="min-w-0 truncate text-right text-bronze">
                  {input.saved}
                </span>
              ) : input.onAdd ? (
                <button
                  type="button"
                  className="link-btn"
                  aria-label={`Add ${input.name}`}
                  onClick={input.onAdd}
                >
                  Add
                </button>
              ) : null}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="btn btn-primary"
            autoFocus
            onClick={onRead}
          >
            Read me
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Add more first
          </button>
        </div>
      </div>
    </Modal>
  );
}
