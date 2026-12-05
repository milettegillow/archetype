import { formatScore } from "@/lib/bigFive";

const BRONZE = "#e0ac68";
const EDGE = "#8f6435";
const DEEP = "#5c4024";
const RIVET = "#c08c52";
const WELL = "#120d09";

/* Big Five tube ------------------------------------------------------------- */

type TubeProps = {
  label: string;
  value?: number | null;
  max?: number;
};

export function Tube({ label, value = null, max = 100 }: TubeProps) {
  const fraction = value === null ? 0 : Math.min(Math.max(value / max, 0), 1);
  return (
    <figure className="flex flex-col items-center gap-2">
      <span className="font-display text-[16px] font-medium leading-none text-bronze">
        {value === null ? "–" : formatScore(value)}
      </span>
      <div
        aria-hidden
        className="well relative h-[120px] w-[28px] overflow-hidden rounded-full"
        style={{ boxShadow: "inset 0 0 8px rgb(0 0 0 / 0.8)" }}
      >
        {value !== null ? (
          <span
            key={`${value}/${max}`}
            className="tube-fill absolute inset-x-0 bottom-0"
            style={{ height: `${fraction * 100}%`, background: RIVET }}
          />
        ) : null}
        <span className="absolute left-[5px] top-3 h-[96px] w-[3px] rounded-full bg-white/[0.06]" />
      </div>
      <figcaption className="text-ink">{label}</figcaption>
    </figure>
  );
}

/* Colour pie dial ------------------------------------------------------------ */

export function ColourDial({ displaySize = 170 }: { displaySize?: number }) {
  const size = 260;
  const c = size / 2;
  const socketRadius = 86;
  const sockets = Array.from({ length: 5 }, (_, i) => {
    const angle = (-90 + i * 72) * (Math.PI / 180);
    return { x: c + socketRadius * Math.cos(angle), y: c + socketRadius * Math.sin(angle) };
  });
  const ticks = Array.from({ length: 40 }, (_, i) => i * 9);

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      width={displaySize}
      height={displaySize}
      role="img"
      aria-label="Colour pie dial, no colours set"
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
      <circle cx={c} cy={c} r={114} fill="url(#dial-face)" stroke="#1a120c" strokeWidth={4} />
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
          <circle cx={s.x} cy={s.y} r={21} fill={DEEP} stroke={EDGE} strokeWidth={2} />
          <circle cx={s.x} cy={s.y} r={15} fill={WELL} />
          <circle cx={s.x - 4} cy={s.y - 5} r={4} fill="#ffffff" opacity={0.05} />
        </g>
      ))}
      <circle cx={c} cy={c} r={26} fill="#1a120c" stroke={EDGE} strokeWidth={2} />
      <circle cx={c} cy={c} r={7} fill={RIVET} />
    </svg>
  );
}

/* Round gauge ----------------------------------------------------------------- */

export function Gauge({ name }: { name: string }) {
  const size = 170;
  const c = size / 2;
  // Sweep runs clockwise from 225deg (bottom left) through the top to -45deg (bottom right).
  const start = 135; // SVG angle, measured clockwise from the positive x axis
  const sweep = 270;
  const ticks = Array.from({ length: 11 }, (_, i) => start + (sweep / 10) * i);
  const rest = start;
  const needleLength = 56;
  const rad = (rest * Math.PI) / 180;

  return (
    <figure className="flex flex-col items-center gap-2 text-center">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        width={80}
        height={80}
        role="img"
        aria-label={`${name} gauge, at rest`}
      >
        <circle cx={c} cy={c} r={80} fill={EDGE} />
        <circle cx={c} cy={c} r={74} fill={WELL} stroke="#1a120c" strokeWidth={3} />
        {ticks.map((deg, i) => {
          const r = (deg * Math.PI) / 180;
          const outer = 64;
          const inner = i % 5 === 0 ? 52 : 57;
          return (
            <line
              key={deg}
              x1={c + outer * Math.cos(r)}
              y1={c + outer * Math.sin(r)}
              x2={c + inner * Math.cos(r)}
              y2={c + inner * Math.sin(r)}
              stroke={EDGE}
              strokeWidth={i % 5 === 0 ? 2.5 : 1.5}
              strokeLinecap="round"
            />
          );
        })}
        <line
          x1={c}
          y1={c}
          x2={c + needleLength * Math.cos(rad)}
          y2={c + needleLength * Math.sin(rad)}
          stroke={BRONZE}
          strokeWidth={3}
          strokeLinecap="round"
        />
        <circle cx={c} cy={c} r={8} fill={RIVET} />
      </svg>
      <figcaption>
        <h3 className="text-[18px] text-ink">{name}</h3>
        <p className="text-ink-muted">Waiting</p>
      </figcaption>
    </figure>
  );
}

/* Porthole ---------------------------------------------------------------------- */

export function Porthole({ label }: { label: string }) {
  return (
    <figure className="flex flex-col items-center gap-2">
      <div
        aria-hidden
        className="h-16 w-16 rounded-full"
        style={{
          border: `4px solid ${EDGE}`,
          background: `radial-gradient(circle at 35% 30%, #1d1610, ${WELL} 70%)`,
          boxShadow: "inset 0 0 10px rgb(0 0 0 / 0.9), 0 0 0 2px #1a120c",
        }}
      />
      <figcaption className="text-ink">{label}</figcaption>
    </figure>
  );
}

/* Bulb ---------------------------------------------------------------------------- */

export function Bulb() {
  return (
    <div
      aria-hidden
      className="h-9 w-9 shrink-0 rounded-full"
      style={{
        border: `2px solid ${EDGE}`,
        background: `radial-gradient(circle at 38% 32%, #2a2017, ${WELL} 72%)`,
        boxShadow: "inset 0 0 6px rgb(0 0 0 / 0.85)",
      }}
    />
  );
}

/* Lever toggle --------------------------------------------------------------------- */

export function LeverToggle({ labelId }: { labelId: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={false}
      aria-labelledby={labelId}
      disabled
      className="lever relative h-[38px] w-[88px] cursor-not-allowed rounded-full opacity-50"
      style={{
        background: WELL,
        border: `2px solid ${EDGE}`,
        boxShadow: "inset 0 0 0 2px #1a120c, inset 0 2px 6px rgb(0 0 0 / 0.8)",
      }}
    >
      <span
        aria-hidden
        className="absolute left-[4px] top-1/2 h-[26px] w-[26px] -translate-y-1/2 rounded-full"
        style={{
          background: `radial-gradient(circle at 35% 30%, ${BRONZE}, ${EDGE} 75%)`,
          boxShadow: "0 2px 4px rgb(0 0 0 / 0.6)",
        }}
      />
    </button>
  );
}
