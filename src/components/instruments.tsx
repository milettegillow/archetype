"use client";

import { useState, type CSSProperties } from "react";
import { formatPercent } from "@/lib/bigFive";
import { glowOpacity } from "@/lib/colour-pie-score";
import {
  COLOUR_HEX,
  COLOUR_NAMES,
  COLOURS,
  type Colour,
} from "@/lib/colour-pie-bank";

/** Rounds SVG coordinates so server and browser render identical markup. */
const r2 = (n: number) => Math.round(n * 100) / 100;

const BRONZE = "#e0ac68";
const EDGE = "#8f6435";
const DEEP = "#5c4024";
const RIVET = "#c08c52";
const WELL = "#120d09";

/* Big Five tube ------------------------------------------------------------- */

type TubeProps = {
  label: string;
  /** Percentage, 0 to 100. */
  value?: number | null;
};

export function Tube({ label, value = null }: TubeProps) {
  const fraction = value === null ? 0 : Math.min(Math.max(value / 100, 0), 1);
  const reading = value === null ? "–" : formatPercent(value);
  return (
    <>
      <figure className="flex flex-col items-center gap-2 max-md:hidden">
        <span className="font-display text-[16px] font-medium leading-none text-bronze">
          {reading}
        </span>
        <div
          aria-hidden
          className="well relative h-[120px] w-[28px] overflow-hidden rounded-full"
          style={{ boxShadow: "inset 0 0 8px rgb(0 0 0 / 0.8)" }}
        >
          {value !== null ? (
            <span
              key={value}
              className="tube-fill absolute inset-x-0 bottom-0"
              style={{ height: `${fraction * 100}%`, background: RIVET }}
            />
          ) : null}
          <span className="absolute left-[5px] top-3 h-[96px] w-[3px] rounded-full bg-white/[0.06]" />
        </div>
        <figcaption className="text-ink">{label}</figcaption>
      </figure>

      {/* Under 768px: label and value on one line, the tube full width below. */}
      <figure className="flex w-full flex-col gap-[6px] md:hidden">
        <div className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 text-ink">{label}</span>
          <span className="shrink-0 font-display text-[16px] font-medium leading-none text-bronze">
            {reading}
          </span>
        </div>
        <div
          aria-hidden
          className="well relative h-[14px] w-full overflow-hidden rounded-full"
          style={{ boxShadow: "inset 0 0 8px rgb(0 0 0 / 0.8)" }}
        >
          {value !== null ? (
            <span
              key={value}
              className="tube-fill-x absolute inset-y-0 left-0"
              style={{ width: `${fraction * 100}%`, background: RIVET }}
            />
          ) : null}
          <span className="absolute top-[2px] right-3 left-3 h-[2px] rounded-full bg-white/[0.06]" />
        </div>
      </figure>
    </>
  );
}

/* Colour pie dial ------------------------------------------------------------ */

type ColourDialProps = {
  displaySize?: number;
  /** Chosen colours, strongest first. Each lights its own socket. */
  lit?: Colour[];
  /** 0 to 100 per colour. When given, a chosen socket glows by its strength. */
  strengths?: Partial<Record<Colour, number>>;
};

/** Sockets run clockwise from the top in pie order: white, blue, black, red, green. */
export function ColourDial({
  displaySize = 170,
  lit = [],
  strengths,
}: ColourDialProps) {
  const size = 260;
  const c = size / 2;
  const socketRadius = 86;
  const sockets = Array.from({ length: 5 }, (_, i) => {
    const angle = (-90 + i * 72) * (Math.PI / 180);
    return {
      colour: COLOURS[i],
      x: r2(c + socketRadius * Math.cos(angle)),
      y: r2(c + socketRadius * Math.sin(angle)),
    };
  });
  const ticks = Array.from({ length: 40 }, (_, i) => i * 9);

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      width={displaySize}
      height={displaySize}
      role="img"
      aria-label={
        lit.length
          ? `Colour pie dial: ${lit.map((c) => COLOUR_NAMES[c]).join(", ")}`
          : "Colour pie dial, no colours set"
      }
      className="max-w-full"
    >
      <defs>
        <radialGradient id="dial-face" cx="50%" cy="40%" r="65%">
          <stop offset="0%" stopColor="#2c2016" />
          <stop offset="100%" stopColor="#160f0a" />
        </radialGradient>
        <linearGradient id="dial-rim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={BRONZE} />
          <stop offset="55%" stopColor={EDGE} />
          <stop offset="100%" stopColor={DEEP} />
        </linearGradient>
      </defs>
      <circle cx={c} cy={c} r={124} fill="url(#dial-rim)" />
      <circle
        cx={c}
        cy={c}
        r={114}
        fill="url(#dial-face)"
        stroke="#1a120c"
        strokeWidth={4}
      />
      {ticks.map((deg) => (
        <line
          key={deg}
          x1={c}
          y1={c - 108}
          x2={c}
          y2={c - (deg % 72 === 0 ? 98 : 103)}
          stroke={EDGE}
          strokeWidth={deg % 72 === 0 ? 2.5 : 1.2}
          transform={`rotate(${deg} ${c} ${c})`}
        />
      ))}
      {sockets.map((s, i) => (
        <g key={i}>
          <circle
            cx={s.x}
            cy={s.y}
            r={21}
            fill={DEEP}
            stroke={EDGE}
            strokeWidth={2}
          />
          <circle cx={s.x} cy={s.y} r={15} fill={WELL} />
          {(() => {
            const rank = lit.indexOf(s.colour);
            return (
              <circle
                className="dial-light"
                data-lit={rank >= 0 ? "true" : undefined}
                cx={s.x}
                cy={s.y}
                r={rank <= 0 ? 15 : 12}
                fill={COLOUR_HEX[s.colour]}
                stroke={s.colour === "black" ? BRONZE : "none"}
                strokeWidth={s.colour === "black" ? 2 : 0}
                style={
                  {
                    "--light-opacity":
                      strengths?.[s.colour] !== undefined
                        ? glowOpacity(strengths[s.colour] as number)
                        : rank <= 0
                          ? 1
                          : 0.75,
                    transitionDelay: `${Math.max(rank, 0) * 400}ms`,
                  } as CSSProperties
                }
              />
            );
          })()}
          <circle
            cx={s.x - 4}
            cy={s.y - 5}
            r={4}
            fill="#ffffff"
            opacity={0.05}
          />
        </g>
      ))}
      <circle
        cx={c}
        cy={c}
        r={26}
        fill="#1a120c"
        stroke={EDGE}
        strokeWidth={2}
      />
      <circle cx={c} cy={c} r={7} fill={RIVET} />
    </svg>
  );
}

/* Round gauge ----------------------------------------------------------------- */

const GAUGE_START = 135; // SVG degrees, clockwise from the positive x axis: bottom left
const GAUGE_SWEEP = 270;

export type GaugeReading = {
  /** Position of the result among the system's options. */
  index: number;
  count: number;
  result: string;
  secondary?: string | null;
};

type GaugeProps = {
  name: string;
  reading?: GaugeReading | null;
  /** Stagger before the needle swings, in ms. */
  delay?: number;
  /** Twitch the needle while a reading is in progress. */
  wobble?: boolean;
};

export function Gauge({
  name,
  reading = null,
  delay = 0,
  wobble = false,
}: GaugeProps) {
  const size = 170;
  const c = size / 2;
  const ticks = Array.from(
    { length: 11 },
    (_, i) => GAUGE_START + (GAUGE_SWEEP / 10) * i,
  );
  const needleLength = 56;
  const rad = (GAUGE_START * Math.PI) / 180;
  // Options are spread evenly, each in the middle of its own slice of the arc.
  const swing = reading
    ? (GAUGE_SWEEP * (reading.index + 0.5)) / reading.count
    : 0;

  return (
    <figure className="flex flex-col items-center gap-1 text-center">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        width={80}
        height={80}
        className="max-md:h-[72px] max-md:w-[72px]"
        role="img"
        aria-label={
          reading
            ? `${name} gauge: ${reading.result}`
            : `${name} gauge, at rest`
        }
      >
        <circle cx={c} cy={c} r={80} fill={EDGE} />
        <circle
          cx={c}
          cy={c}
          r={74}
          fill={WELL}
          stroke="#1a120c"
          strokeWidth={3}
        />
        {ticks.map((deg, i) => {
          const r = (deg * Math.PI) / 180;
          const outer = 64;
          const inner = i % 5 === 0 ? 52 : 57;
          return (
            <line
              key={deg}
              x1={r2(c + outer * Math.cos(r))}
              y1={r2(c + outer * Math.sin(r))}
              x2={r2(c + inner * Math.cos(r))}
              y2={r2(c + inner * Math.sin(r))}
              stroke={EDGE}
              strokeWidth={i % 5 === 0 ? 2.5 : 1.5}
              strokeLinecap="round"
            />
          );
        })}
        <g
          className="gauge-needle"
          style={{
            transformOrigin: `${c}px ${c}px`,
            transform: `rotate(${swing}deg)`,
            transitionDelay: `${delay}ms`,
          }}
        >
          <g
            className={wobble ? "gauge-wobble" : undefined}
            style={{ transformOrigin: `${c}px ${c}px` }}
          >
            <line
              x1={c}
              y1={c}
              x2={r2(c + needleLength * Math.cos(rad))}
              y2={r2(c + needleLength * Math.sin(rad))}
              stroke={BRONZE}
              strokeWidth={3}
              strokeLinecap="round"
            />
          </g>
        </g>
        <circle cx={c} cy={c} r={8} fill={RIVET} />
      </svg>
      <figcaption className="flex flex-col items-center">
        <h3 className="text-[18px] text-ink">{name}</h3>
        {reading ? (
          <>
            <p className="font-display text-[20px] leading-tight font-medium text-bronze">
              {reading.result}
            </p>
            {reading.secondary ? (
              <p className="leading-snug text-ink">
                {reading.secondary} second
              </p>
            ) : null}
          </>
        ) : (
          <p className="text-ink">Waiting</p>
        )}
      </figcaption>
    </figure>
  );
}

/* Porthole ---------------------------------------------------------------------- */

export function Porthole({
  label,
  result = null,
}: {
  label: string;
  result?: string | null;
}) {
  return (
    <figure className="flex flex-col items-center gap-2">
      <div
        aria-hidden
        className="porthole h-16 w-16 rounded-full"
        data-lit={result ? "true" : undefined}
        style={{ border: `4px solid ${EDGE}` }}
      />
      <figcaption className="flex flex-col items-center text-center">
        <span className="text-ink">{label}</span>
        {result ? (
          <span className="font-display text-[18px] leading-tight font-medium text-bronze">
            {result}
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}

/* Bulb ---------------------------------------------------------------------------- */

export function Bulb({
  lit = false,
  delay = 0,
}: {
  lit?: boolean;
  delay?: number;
}) {
  return (
    <div
      aria-hidden
      className="bulb h-9 w-9 shrink-0 rounded-full max-md:h-8 max-md:w-8"
      data-lit={lit ? "true" : undefined}
      style={{ border: `2px solid ${EDGE}`, transitionDelay: `${delay}ms` }}
    />
  );
}

/* Lever toggle --------------------------------------------------------------------- */

export function LeverToggle({
  labelId,
  active,
  onPull,
}: {
  labelId: string;
  active: boolean;
  onPull: () => void;
}) {
  const [pulled, setPulled] = useState(false);

  function pull() {
    if (!active || pulled) return;
    setPulled(true);
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    window.setTimeout(onPull, reduced ? 0 : 400);
  }

  return (
    <button
      type="button"
      aria-labelledby={labelId}
      disabled={!active}
      onClick={pull}
      data-active={active || undefined}
      className="lever relative h-[38px] w-[88px] rounded-full"
      style={{
        background: WELL,
        border: `2px solid ${EDGE}`,
        boxShadow: "inset 0 0 0 2px #1a120c, inset 0 2px 6px rgb(0 0 0 / 0.8)",
      }}
    >
      <span
        aria-hidden
        className="lever-knob absolute left-[4px] top-1/2 h-[26px] w-[26px] -translate-y-1/2 rounded-full"
        data-pulled={pulled || undefined}
        style={{
          background: `radial-gradient(circle at 35% 30%, ${BRONZE}, ${EDGE} 75%)`,
        }}
      />
    </button>
  );
}
