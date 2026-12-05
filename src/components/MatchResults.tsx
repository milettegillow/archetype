"use client";

import { useEffect, useRef } from "react";
import { COLOUR_HEX, COLOUR_NAMES } from "@/lib/colour-pie-bank";
import type { MatchResults as Results } from "@/lib/franchise";
import { capitalise } from "@/lib/profile";

function score(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export function MatchResults({
  results,
  onClose,
}: {
  results: Results;
  onClose: () => void;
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
      aria-labelledby="match-title"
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
          <h2 id="match-title" className="mb-5 text-[32px] text-ink">
            {results.canonical_name}
          </h2>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-left">
              <thead>
                <tr className="border-b border-bronze-deep">
                  {[
                    "Rank",
                    "Character",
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
                {results.rows.map((row, i) => (
                  <tr
                    key={row.name}
                    className="border-b border-bronze-deep/50 align-top"
                  >
                    <td className="px-3 py-3">{i + 1}</td>
                    <th
                      scope="row"
                      className="px-3 py-3 font-medium whitespace-nowrap"
                    >
                      {row.name}
                    </th>
                    <td className="px-3 py-3">
                      <span
                        className="flex gap-1.5"
                        aria-label={row.colours
                          .map((c) => COLOUR_NAMES[c])
                          .join(", ")}
                      >
                        {row.colours.map((c) => (
                          <span
                            key={c}
                            aria-hidden
                            className="inline-block h-3.5 w-3.5 rounded-full"
                            style={{
                              background: COLOUR_HEX[c],
                              boxShadow:
                                c === "black"
                                  ? "0 0 0 1.5px #e0ac68"
                                  : "0 0 0 1px #1a120c",
                            }}
                          />
                        ))}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      {capitalise(row.element.primary)}
                    </td>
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

          {results.misses.length ? (
            <div className="mt-8 flex flex-col gap-3">
              <h3 className="text-[24px] text-ink">What the scores miss</h3>
              {results.misses.map((m) => (
                <p key={m.name}>
                  <span className="font-semibold">{m.name}.</span> {m.note}
                </p>
              ))}
            </div>
          ) : null}
        </section>
      </div>
    </dialog>
  );
}
