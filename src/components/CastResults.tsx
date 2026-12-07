"use client";

import { useState, type KeyboardEvent } from "react";
import { MatchTable, Misses, Overlay, score } from "@/components/MatchResults";
import { FRANCHISES } from "@/data/franchises";
import type { CastResults as Results, CastRow } from "@/lib/franchise";

const TOP = 20;

type Tab = "top" | "franchise";

const TABS: { id: Tab; label: string }[] = [
  { id: "top", label: "Top 20" },
  { id: "franchise", label: "By franchise" },
];

/**
 * Each franchise's best match: films first, then TV, in list order. Rows are
 * sorted best first, so the first row for a franchise is its best.
 */
export function bestByFranchise(rows: CastRow[]): CastRow[] {
  return FRANCHISES.flatMap((f) => {
    const best = rows.find((r) => r.franchise === f.name);
    return best ? [best] : [];
  });
}

export function CastResults({
  results,
  onClose,
}: {
  results: Results;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>("top");

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = tab === "top" ? "franchise" : "top";
    setTab(next);
    document.getElementById(`cast-tab-${next}`)?.focus();
  }

  return (
    <Overlay labelledBy="cast-title" onClose={onClose}>
      <h2 id="cast-title" className="mb-5 text-[32px] text-ink">
        Your cast
      </h2>

      <div
        role="tablist"
        aria-label="Your cast"
        className="mb-5 flex gap-6 border-b border-bronze-deep"
        onKeyDown={onKeyDown}
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`cast-tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls={`cast-panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            className="tab"
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div
        id={`cast-panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`cast-tab-${tab}`}
      >
        {tab === "top" ? (
          <MatchTable rows={results.rows.slice(0, TOP)} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left">
              <thead>
                <tr className="border-b border-bronze-deep">
                  {["Franchise", "Character", "Total", "Why"].map((h) => (
                    <th key={h} scope="col" className="px-3 py-2 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bestByFranchise(results.rows).map((row) => (
                  <tr
                    key={row.franchise}
                    className="border-b border-bronze-deep/50 align-top"
                  >
                    <th scope="row" className="px-3 py-3 font-medium">
                      {row.franchise}
                    </th>
                    <td className="px-3 py-3 whitespace-nowrap">{row.name}</td>
                    <td className="px-3 py-3 font-display text-[20px] font-medium text-bronze">
                      {score(row.total)}/9
                    </td>
                    <td className="min-w-[260px] px-3 py-3">{row.line}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Misses misses={results.misses} />
    </Overlay>
  );
}
