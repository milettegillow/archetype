"use client";

import { Droplet, Flame, Mountain, Wind, type LucideIcon } from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";
import {
  BadgerIcon,
  LionIcon,
  RavenIcon,
  SnakeIcon,
} from "@/components/icons/houses";
import {
  ELEMENTS,
  HOUSES,
  MORALS,
  ORDERS,
  TEMPERAMENTS,
} from "@/lib/profile-options";

/**
 * A square tile split by an offset diagonal: the primary fills most of it, the
 * secondary the bottom-right triangle. Alignment shows a 3 × 3 grid instead.
 */

export type TileSystem = "house" | "element" | "temperament" | "alignment";

export function isTileSystem(x: string): x is TileSystem {
  return (
    x === "house" || x === "element" || x === "temperament" || x === "alignment"
  );
}

const LIGHT_ICON = "#f3e6cf";
const DARK_ICON = "#2b2118";

type Option = { colour: string; light?: boolean; icon?: "house" | LucideIcon };

const HOUSE_OPTIONS: Record<(typeof HOUSES)[number], Option> = {
  Gryffindor: { colour: "#8e2a24", icon: "house" },
  Hufflepuff: { colour: "#c99a2e", icon: "house" },
  Ravenclaw: { colour: "#2b4f86", icon: "house" },
  Slytherin: { colour: "#2f6b45", icon: "house" },
};

const HOUSE_ICONS: Record<
  (typeof HOUSES)[number],
  (p: { className?: string }) => ReactNode
> = {
  Gryffindor: LionIcon,
  Hufflepuff: BadgerIcon,
  Ravenclaw: RavenIcon,
  Slytherin: SnakeIcon,
};

const ELEMENT_OPTIONS: Record<(typeof ELEMENTS)[number], Option> = {
  water: { colour: "#2f6d9e", icon: Droplet },
  earth: { colour: "#5d7a3a", icon: Mountain },
  fire: { colour: "#c4622d", icon: Flame },
  air: { colour: "#b9c4c9", icon: Wind, light: true },
};

const TEMPERAMENT_OPTIONS: Record<(typeof TEMPERAMENTS)[number], Option> = {
  sanguine: { colour: "#a8322d" },
  choleric: { colour: "#c99a2e" },
  melancholic: { colour: "#2a2530" },
  phlegmatic: { colour: "#d9d2bf", light: true },
};

function oneOf<T extends string>(options: readonly T[], x: unknown): T | null {
  return typeof x === "string" && (options as readonly string[]).includes(x)
    ? (x as T)
    : null;
}

function obj(x: unknown): Record<string, unknown> {
  return x && typeof x === "object" ? (x as Record<string, unknown>) : {};
}

/** The part of a split to draw: its colour and, optionally, its icon or image. */
type Part = {
  key: string;
  colour: string;
  light: boolean;
  icon: ReactNode;
  image: string | null;
};

/**
 * Draws one part: its colour, then its image cover-fit under a 35% tint of the
 * colour so the colour still reads. The icon only shows if there is no image
 * or the image fails to load.
 */
function PartFill({
  part: p,
  className,
  iconClass,
}: {
  part: Part;
  className: string;
  iconClass: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const showImage = p.image !== null && failed !== p.image;
  const markFailed = () => setFailed(p.image);
  return (
    <div className={className} style={{ background: p.colour }}>
      {showImage ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={p.image!}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            onError={markFailed}
            ref={(img) => {
              // An image that failed before hydration never fires onError.
              if (img?.complete && img.naturalWidth === 0) markFailed();
            }}
          />
          <span
            className="absolute inset-0"
            style={{ background: `${p.colour}59` }}
          />
        </>
      ) : p.icon ? (
        <span
          className={iconClass}
          style={{ color: p.light ? DARK_ICON : LIGHT_ICON }}
        >
          {p.icon}
        </span>
      ) : null}
    </div>
  );
}

function part(
  system: TileSystem,
  name: string | null,
  iconClass: string,
): Part | null {
  if (!name) return null;
  let option: Option | undefined;
  let icon: ReactNode = null;
  let image: string | null = null;
  if (system === "house") {
    const house = oneOf(HOUSES, name);
    if (!house) return null;
    option = HOUSE_OPTIONS[house];
    const Icon = HOUSE_ICONS[house];
    icon = <Icon className={iconClass} />;
    image = `/houses/${house.toLowerCase()}.webp`;
  } else if (system === "element") {
    const element = oneOf(ELEMENTS, name);
    if (!element) return null;
    option = ELEMENT_OPTIONS[element];
    const Icon = option.icon as LucideIcon;
    icon = <Icon className={iconClass} strokeWidth={2} aria-hidden />;
    image = `/elements/${element}.webp`;
  } else if (system === "temperament") {
    const t = oneOf(TEMPERAMENTS, name);
    if (!t) return null;
    option = TEMPERAMENT_OPTIONS[t];
    image = `/temperaments/${t}.webp`;
  }
  if (!option) return null;
  return {
    key: name,
    colour: option.colour,
    light: Boolean(option.light),
    icon,
    image,
  };
}

type Props = {
  system: TileSystem;
  /** The stored value: { primary, secondary }, or { order, moral } for alignment. Null when empty. */
  value: unknown;
  /** Size classes for the square, e.g. "h-20 w-20". */
  className?: string;
  /** Stagger before the wipe, in ms. */
  delay?: number;
  /** One option in full colour with its icon centred, no split. Uses value.primary. */
  single?: boolean;
  /** Wipe in on mount. Off for the small option tiles in the drawer. */
  animate?: boolean;
};

export function ResultTile({
  system,
  value,
  className = "",
  delay = 0,
  single = false,
  animate = true,
}: Props) {
  const v = obj(value);
  const wipe = (kind: "primary" | "secondary") =>
    animate ? `tile-wipe-${kind}` : "";
  const style = { "--tile-delay": `${delay}ms` } as CSSProperties;

  if (system === "alignment") {
    const order = oneOf(ORDERS, v.order);
    const moral = oneOf(MORALS, v.moral);
    return (
      <div
        aria-hidden
        className={`result-tile result-tile-grid ${className}`}
        style={style}
      >
        <div className="result-tile-cells">
          {/* Rows: good, neutral, evil. Columns: lawful, neutral, chaotic. */}
          {MORALS.map((m) =>
            ORDERS.map((o) => {
              const lit = o === order && m === moral;
              return (
                <span key={`${o}-${m}`} className="result-tile-cell">
                  {lit ? (
                    <span
                      key={`${o}-${m}-lit`}
                      className={`result-tile-cell-lit ${wipe("primary")}`}
                    />
                  ) : null}
                </span>
              );
            }),
          )}
        </div>
        <span className="result-tile-ring" />
      </div>
    );
  }

  const primary = part(
    system,
    typeof v.primary === "string" ? v.primary : null,
    "h-full w-full",
  );
  const secondary = part(
    system,
    typeof v.secondary === "string" ? v.secondary : null,
    "h-full w-full",
  );
  const filled = primary && secondary;

  if (single) {
    return (
      <div aria-hidden className={`result-tile ${className}`} style={style}>
        {primary ? (
          <PartFill
            part={primary}
            className={`result-tile-full ${wipe("primary")}`}
            iconClass="result-tile-icon-single"
          />
        ) : null}
        <span className="result-tile-ring" />
      </div>
    );
  }

  return (
    <div aria-hidden className={`result-tile ${className}`} style={style}>
      {filled ? (
        <>
          <PartFill
            key={`p-${primary.key}`}
            part={primary}
            className={`result-tile-primary ${wipe("primary")}`}
            iconClass="result-tile-icon-primary"
          />
          <PartFill
            key={`s-${secondary.key}`}
            part={secondary}
            className={`result-tile-secondary ${wipe("secondary")}`}
            iconClass="result-tile-icon-secondary"
          />
        </>
      ) : null}
      <svg
        className="result-tile-diagonal"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        data-empty={filled ? undefined : "true"}
      >
        <line
          x1="22"
          y1="100"
          x2="100"
          y2="22"
          stroke="#e0ac68"
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span className="result-tile-ring" />
    </div>
  );
}
