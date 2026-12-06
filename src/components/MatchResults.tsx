"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { COLOUR_HEX, COLOUR_NAMES, type Colour } from "@/lib/colour-pie-bank";
import type { MatchResults as Results, MatchRow } from "@/lib/franchise";
import { capitalise } from "@/lib/profile";

export function score(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/** A full-screen overlay with a Close button, holding one panel. */
export function Overlay({
  labelledBy,
  onClose,
  children,
}: {
  labelledBy: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    const handleClose = () => {
      if (!dialog.open) onCloseRef.current();
    };
    dialog.addEventListener("close", handleClose);
    return () => {
      dialog.removeEventListener("close", handleClose);
      if (dialog.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      className="colour-flow m-0 h-dvh max-h-none w-screen max-w-none bg-room/95 p-0 text-ink"
    >
      <div className="relative flex min-h-full items-start justify-center px-4 pt-24 pb-10 sm:px-6">
        <button
          type="button"
          className="btn absolute top-6 right-6"
          onClick={() => ref.current?.close()}
        >
          Close
        </button>

        <section className="panel w-full max-w-[1200px] p-6 sm:p-8">
          <span aria-hidden className="rivet left-2" />
          <span aria-hidden className="rivet right-2" />
          {children}
        </section>
      </div>
    </dialog>
  );
}

function Colours({ colours }: { colours: Colour[] }) {
  return (
    <span
      className="flex gap-1.5"
      aria-label={colours.map((c) => COLOUR_NAMES[c]).join(", ")}
    >
      {colours.map((c) => (
        <span
          key={c}
          aria-hidden
          className="inline-block h-3.5 w-3.5 rounded-full"
          style={{
            background: COLOUR_HEX[c],
            boxShadow:
              c === "black" ? "0 0 0 1.5px #e0ac68" : "0 0 0 1px #1a120c",
          }}
        />
      ))}
    </span>
  );
}

/** The ranked table. With franchise on each row, adds a Franchise column. */
export function MatchTable({
  rows,
}: {
  rows: (MatchRow & { franchise?: string })[];
}) {
  const withFranchise = rows.some((r) => r.franchise);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[900px] border-collapse text-left">
        <thead>
          <tr className="border-b border-bronze-deep">
            {[
              "Rank",
              "Character",
              ...(withFranchise ? ["Franchise"] : []),
              "Colours",
              "Element",
              "House",
              "Systems",
              "Traits",
              "Total",
              "Why",
            ].map((h) => (
              <th key={h} scope="col" className="px-3 py-2 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={`${row.franchise ?? ""}-${row.name}`}
              className="border-b border-bronze-deep/50 align-top"
            >
              <td className="px-3 py-3">{i + 1}</td>
              <th
                scope="row"
                className="px-3 py-3 font-medium whitespace-nowrap"
              >
                {row.name}
              </th>
              {withFranchise ? (
                <td className="px-3 py-3">{row.franchise}</td>
              ) : null}
              <td className="px-3 py-3">
                <Colours colours={row.colours} />
              </td>
              <td className="px-3 py-3">{capitalise(row.element.primary)}</td>
              <td className="px-3 py-3">{row.house.primary}</td>
              <td className="px-3 py-3">{score(row.systems)}/3</td>
              <td className="px-3 py-3">{score(row.traits)}/6</td>
              <td className="px-3 py-3 font-display text-[20px] font-medium text-bronze">
                {score(row.total)}/9
              </td>
              <td className="min-w-[260px] px-3 py-3">{row.line}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Misses({ misses }: { misses: Results["misses"] }) {
  if (!misses.length) return null;
  return (
    <div className="mt-8 flex flex-col gap-3">
      <h3 className="text-[24px] text-ink">What the scores miss</h3>
      {misses.map((m) => (
        <p key={m.name}>
          <span className="font-semibold">{m.name}.</span> {m.note}
        </p>
      ))}
    </div>
  );
}

export function MatchResults({
  results,
  onClose,
}: {
  results: Results;
  onClose: () => void;
}) {
  return (
    <Overlay labelledBy="match-title" onClose={onClose}>
      <h2 id="match-title" className="mb-5 text-[32px] text-ink">
        {results.canonical_name}
      </h2>
      <MatchTable rows={results.rows} />
      <Misses misses={results.misses} />
    </Overlay>
  );
}
