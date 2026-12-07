"use client";

import { useState, type CSSProperties } from "react";
import { formatPercent } from "@/lib/bigFive";
import { glowOpacity } from "@/lib/colour-pie-score";
import { ResultTile, type TileSystem } from "@/components/ResultTile";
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

/** A horizontal tube: label and value on one line, the tube full width below. */
export function TubeRow({
  label,
  value = null,
  className = "",
}: TubeProps & { className?: string }) {
  const fraction = value === null ? 0 : Math.min(Math.max(value / 100, 0), 1);
  return (
    <figure className={`flex w-full flex-col gap-[6px] ${className}`}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 text-ink">{label}</span>
        <span className="shrink-0 font-display text-[16px] font-medium leading-none text-bronze">
          {value === null ? "–" : formatPercent(value)}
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
  );
}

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
      <TubeRow label={label} value={value} className="md:hidden" />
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
  className?: string;
};

/** Sockets run clockwise from the top in pie order: white, blue, black, red, green. */
export function ColourDial({
  displaySize = 170,
  lit = [],
  strengths,
  className = "",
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
      className={`max-w-full ${className}`}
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

/* Reading: a result tile with its name, result and secondary ---------------- */

export type ReadingText = {
  result: string;
  secondary?: string | null;
};

type ReadingProps = {
  name: string;
  system: TileSystem;
  /** The stored value, or null while waiting. */
  value: unknown;
  text: ReadingText | null;
  /** Stagger before the tile wipes in, in ms. */
  delay?: number;
};

export function Reading({
  name,
  system,
  value,
  text,
  delay = 0,
}: ReadingProps) {
  return (
    <figure className="flex flex-col items-center gap-1 text-center">
      <ResultTile
        system={system}
        value={text ? value : null}
        delay={delay}
        className="lift-target h-20 w-20 max-md:h-[72px] max-md:w-[72px]"
      />
      <figcaption className="flex flex-col items-center">
        <h3 className="text-[18px] text-ink">{name}</h3>
        {text ? (
          <>
            <p className="font-display text-[20px] leading-tight font-medium text-bronze">
              {text.result}
            </p>
            {text.secondary ? (
              <p className="leading-snug text-ink">{text.secondary} second</p>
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

/**
 * The round window itself. With an image, it fills the window under the bronze
 * rim, fading in, with the lit glow kept as a soft overlay on top.
 */
export function PortholeWindow({
  lit,
  image = null,
  className = "h-16 w-16",
}: {
  lit: boolean;
  image?: string | null;
  /** Size classes. */
  className?: string;
}) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  return (
    <div
      aria-hidden
      className={`porthole lift-target relative shrink-0 overflow-hidden rounded-full ${className}`}
      data-lit={lit ? "true" : undefined}
    >
      {image ? (
        // A plain img: these are small, fixed-size and already WebP.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={image}
          alt=""
          className="porthole-img"
          data-loaded={loadedSrc === image ? "true" : undefined}
          onLoad={() => setLoadedSrc(image)}
          // An image can finish loading before React attaches onLoad.
          ref={(img) => {
            if (img?.complete && img.naturalWidth > 0 && loadedSrc !== image)
              setLoadedSrc(image);
          }}
        />
      ) : null}
      <span className="porthole-glow" />
    </div>
  );
}

export function Porthole({
  label,
  result = null,
  image = null,
}: {
  label: string;
  result?: string | null;
  image?: string | null;
}) {
  return (
    <figure className="flex min-w-0 flex-col items-center gap-2">
      <PortholeWindow lit={Boolean(result)} image={result ? image : null} />
      <figcaption className="flex flex-col items-center text-center">
        <span className="text-ink">{label}</span>
        {result ? (
          <span className="font-display text-[18px] leading-tight font-medium break-words text-bronze">
            {result}
          </span>
        ) : (
          <span className="text-ink">Waiting</span>
        )}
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
      className="bulb lift-target h-9 w-9 shrink-0 rounded-full max-md:h-8 max-md:w-8"
      data-lit={lit ? "true" : undefined}
      style={{ "--bulb-delay": `${delay}ms` } as CSSProperties}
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
  /** Runs once the lever has slid across. Resolve false to slide it back. */
  onPull: () => Promise<boolean> | void;
}) {
  const [pulled, setPulled] = useState(false);

  function pull() {
    if (!active || pulled) return;
    setPulled(true);
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    window.setTimeout(
      async () => {
        if ((await onPull()) === false) setPulled(false);
      },
      reduced ? 0 : 400,
    );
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
