"use client";

import { useId, useState } from "react";
import { ResultTile, type TileSystem } from "@/components/ResultTile";
import { alignmentLabel, capitalise } from "@/lib/profile";
import {
  ELEMENTS,
  HOUSES,
  MORALS,
  ORDERS,
  TEMPERAMENTS,
} from "@/lib/profile-options";
import {
  ALIGNMENT_INFO,
  ALIGNMENT_ORDER,
  ELEMENT_INFO,
  HOUSE_INFO,
  TEMPERAMENT_INFO,
  type OptionInfo,
} from "@/lib/system-info";

type Row = {
  key: string;
  name: string;
  info: OptionInfo;
  /** What the tile draws. */
  tile: unknown;
  mark: "Yours" | "Second" | null;
};

function obj(x: unknown): Record<string, unknown> {
  return x && typeof x === "object" ? (x as Record<string, unknown>) : {};
}

function rowsFor(system: TileSystem, value: unknown): Row[] {
  const v = obj(value);

  if (system === "alignment") {
    const mine =
      ORDERS.includes(v.order as never) && MORALS.includes(v.moral as never)
        ? `${v.order}-${v.moral}`
        : null;
    const rows = ALIGNMENT_ORDER.map(({ order, moral }) => ({
      key: `${order}-${moral}`,
      name: alignmentLabel({ order, moral }),
      info: ALIGNMENT_INFO[`${order}-${moral}`],
      tile: { order, moral },
      mark: `${order}-${moral}` === mine ? ("Yours" as const) : null,
    }));
    return [...rows.filter((r) => r.mark), ...rows.filter((r) => !r.mark)];
  }

  const options: { key: string; name: string; info: OptionInfo }[] =
    system === "house"
      ? HOUSES.map((h) => ({ key: h, name: h, info: HOUSE_INFO[h] }))
      : system === "element"
        ? ELEMENTS.map((e) => ({
            key: e,
            name: capitalise(e),
            info: ELEMENT_INFO[e],
          }))
        : TEMPERAMENTS.map((t) => ({
            key: t,
            name: capitalise(t),
            info: TEMPERAMENT_INFO[t],
          }));

  const rows: Row[] = options.map((o) => ({
    ...o,
    tile: { primary: o.key },
    mark:
      o.key === v.primary ? "Yours" : o.key === v.secondary ? "Second" : null,
  }));
  const rank = (r: Row) =>
    r.mark === "Yours" ? 0 : r.mark === "Second" ? 1 : 2;
  // Stable sort keeps the rest in their standard order.
  return [...rows].sort((a, b) => rank(a) - rank(b));
}

/** Every option in the system, the user's first, each expanding to say more. */
export function SystemOptions({
  system,
  value,
}: {
  system: TileSystem;
  value: unknown;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const id = useId();
  const rows = rowsFor(system, value);
  const headingId = `${id}-heading`;

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3 border-t border-bronze-deep pt-4"
    >
      <h3 id={headingId} className="text-[22px] text-ink">
        {system === "alignment" ? "All nine" : "All four"}
      </h3>
      <ul className="flex flex-col gap-1">
        {rows.map((row) => {
          const expanded = open === row.key;
          const moreId = `${id}-${row.key}`;
          return (
            <li key={row.key}>
              <button
                type="button"
                className="option-row"
                aria-expanded={expanded}
                aria-controls={moreId}
                onClick={() => setOpen(expanded ? null : row.key)}
              >
                <ResultTile
                  system={system}
                  value={row.tile}
                  single={system !== "alignment"}
                  animate={false}
                  className="h-10 w-10"
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-display text-[18px] leading-snug font-medium text-ink">
                    {row.name}
                  </span>
                  <span>{row.info.line}</span>
                </span>
                {row.mark ? (
                  <span className="shrink-0 text-bronze">{row.mark}</span>
                ) : null}
              </button>
              <p id={moreId} hidden={!expanded} className="pr-2 pb-2 pl-[60px]">
                {row.info.more}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
