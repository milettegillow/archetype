import { COLOUR_NAMES, type Colour } from "@/lib/colour-pie-bank";
import {
  alignmentLabel,
  capitalise,
  type Moral,
  type Order,
} from "@/lib/profile";
import type { ArguableSystem } from "@/lib/schemas";

export const SYSTEM_TITLES: Record<ArguableSystem, string> = {
  colour_pie: "Colour pie",
  house: "House",
  element: "Element",
  alignment: "Alignment",
  temperament: "Temperament",
  animal: "Animal",
  dog: "Dog",
  creature: "Creature",
};

function obj(x: unknown): Record<string, unknown> {
  return x && typeof x === "object" ? (x as Record<string, unknown>) : {};
}

export function colourList(colours: Colour[]) {
  return colours
    .map((c, i) => (i === 0 ? COLOUR_NAMES[c] : COLOUR_NAMES[c].toLowerCase()))
    .join(", ");
}

/** The main result as shown, e.g. "Ravenclaw", "Air", "Chaotic good", "Blue, black". */
export function resultLabel(system: ArguableSystem, value: unknown): string {
  const v = obj(value);
  switch (system) {
    case "colour_pie":
      return Array.isArray(v.colours) ? colourList(v.colours as Colour[]) : "";
    case "house":
      return String(v.primary ?? "");
    case "element":
    case "temperament":
      return capitalise(String(v.primary ?? ""));
    case "alignment":
      return alignmentLabel({
        order: v.order as Order,
        moral: v.moral as Moral,
      });
    case "animal":
    case "creature":
      return String(v.name ?? "");
    case "dog":
      return String(v.breed ?? "");
  }
}

/** The secondary line, e.g. "Slytherin second", or null. */
export function secondaryLabel(
  system: ArguableSystem,
  value: unknown,
): string | null {
  const v = obj(value);
  if (
    (system === "house" || system === "element" || system === "temperament") &&
    v.secondary
  ) {
    return `${system === "house" ? String(v.secondary) : capitalise(String(v.secondary))} second`;
  }
  return null;
}

export const OUT_OF_STEAM =
  "Archetype is out of steam for this month. Try again soon.";

/** A spirit pick's saved image URL (value.image_url), if it has one. */
export function spiritImageUrl(value: unknown): string | null {
  const url = obj(value).image_url;
  return typeof url === "string" && url ? url : null;
}
