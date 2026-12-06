import type { ReactNode } from "react";
import { TubeRow } from "@/components/instruments";
import { BIG_FIVE_TRAITS, type BigFiveValue } from "@/lib/bigFive";
import {
  COLOUR_HEX,
  COLOUR_NAMES,
  COLOURS,
  type Colour,
} from "@/lib/colour-pie-bank";
import {
  BIG_FIVE_INTRO,
  BIG_FIVE_THEORY,
  COLOUR_PIE_ESSAY_URL,
  COLOUR_PIE_INTRO,
  COLOUR_THEORY,
} from "@/lib/theory";

function Entry({
  heading,
  children,
}: {
  heading: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="flex flex-col gap-1">
      <h4 className="flex items-center gap-2 font-display text-[18px] leading-snug font-medium text-ink">
        {heading}
      </h4>
      <p>{children}</p>
    </li>
  );
}

/** What each colour means, with the user's chosen colours first. */
export function ColourPieTheory({ chosen }: { chosen: Colour[] }) {
  const order = [...chosen, ...COLOURS.filter((c) => !chosen.includes(c))];
  return (
    <section
      aria-labelledby="colour-theory-title"
      className="flex flex-col gap-3 border-t border-bronze-deep pt-4"
    >
      <h3 id="colour-theory-title" className="text-[22px] text-ink">
        The colour pie
      </h3>
      <p>{COLOUR_PIE_INTRO}</p>
      <ul className="flex flex-col gap-3">
        {order.map((c) => (
          <Entry
            key={c}
            heading={
              <>
                <span
                  aria-hidden
                  className="inline-block h-3 w-3 shrink-0 rounded-full border border-bronze-edge"
                  style={{ background: COLOUR_HEX[c] }}
                />
                {COLOUR_NAMES[c]}: {COLOUR_THEORY[c].subtitle}
              </>
            }
          >
            {COLOUR_THEORY[c].line}
          </Entry>
        ))}
      </ul>
      <p>
        Based on Duncan Sabien&apos;s essay The MTG Color Wheel.{" "}
        <a
          className="link-btn"
          href={COLOUR_PIE_ESSAY_URL}
          target="_blank"
          rel="noopener"
        >
          Read the essay
        </a>
      </p>
    </section>
  );
}

/** The Big Five drawer: scores if there are any, then what each trait means. */
export function BigFiveDetail({
  value,
  actions,
}: {
  value: BigFiveValue | null;
  /** Shown at the bottom when there are no scores yet. */
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4">
      {value ? (
        <div className="flex flex-col gap-[14px]">
          {BIG_FIVE_TRAITS.map(({ key, label }) => (
            <TubeRow key={key} label={label} value={value[key]} />
          ))}
        </div>
      ) : null}
      <section
        aria-labelledby="big-five-theory-title"
        className={`flex flex-col gap-3 ${value ? "border-t border-bronze-deep pt-4" : ""}`}
      >
        <h3 id="big-five-theory-title" className="text-[22px] text-ink">
          What it is
        </h3>
        <p>{BIG_FIVE_INTRO}</p>
        <ul className="flex flex-col gap-3">
          {BIG_FIVE_TRAITS.map(({ key, label }) => (
            <Entry key={key} heading={label}>
              {BIG_FIVE_THEORY[key]}
            </Entry>
          ))}
        </ul>
      </section>
      {!value && actions ? (
        <div className="flex flex-wrap gap-3">{actions}</div>
      ) : null}
    </div>
  );
}
