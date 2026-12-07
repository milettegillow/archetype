/**
 * Generates the engraved tile images once, for committing to the repo.
 * Run: npx tsx scripts/generate-tiles.ts <temperaments|houses|elements|all>
 * (or npm run gen:tiles for all). Reads OPENAI_API_KEY from .env.local and
 * skips any image that already exists.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import OpenAI from "openai";
import { generateImage } from "../src/lib/image-gen";

process.loadEnvFile?.(".env.local");

const WOODCUT = "in the style of a medieval humours woodcut";
const ANIMAL_ONLY =
  "the animal alone, with no shields, crests, banners or lettering";
const SCENE_ONLY =
  "a plain natural scene, with no symbols, glyphs or characters";

const SETS = {
  temperaments: {
    sanguine: `a cheerful figure laughing and raising a cup, ${WOODCUT}`,
    choleric: `a fierce, determined figure with a clenched fist, ${WOODCUT}`,
    melancholic: `a pensive figure resting their head on one hand, reading, ${WOODCUT}`,
    phlegmatic: `a serene figure sitting calmly by still water, ${WOODCUT}`,
  },
  houses: {
    gryffindor: `a proud lion with a flowing mane, roaring, ${ANIMAL_ONLY}`,
    hufflepuff: `a sturdy badger standing alert in undergrowth, ${ANIMAL_ONLY}`,
    ravenclaw: `a raven perched on an old book, facing left, ${ANIMAL_ONLY}`,
    slytherin: `a coiled serpent raising its head, ${ANIMAL_ONLY}`,
  },
  elements: {
    water: `a great curling ocean wave, ${SCENE_ONLY}`,
    earth: `a rugged mountain with layered rock, ${SCENE_ONLY}`,
    fire: `a roaring bonfire with rising sparks, ${SCENE_ONLY}`,
    air: `swirling wind and clouds over a high peak, ${SCENE_ONLY}`,
  },
} as const;

type SetName = keyof typeof SETS;

async function generateSet(client: OpenAI, set: SetName) {
  const dir = path.join(process.cwd(), "public", set);
  mkdirSync(dir, { recursive: true });
  for (const [name, subject] of Object.entries(SETS[set])) {
    const file = path.join(dir, `${name}.webp`);
    if (existsSync(file)) {
      console.log(`${set}/${name}: already there, skipped`);
      continue;
    }
    console.log(`${set}/${name}: generating…`);
    writeFileSync(file, await generateImage(client, subject));
    console.log(`${set}/${name}: saved`);
  }
}

async function main() {
  const arg = process.argv[2];
  const sets: SetName[] =
    arg === "all"
      ? (Object.keys(SETS) as SetName[])
      : arg && arg in SETS
        ? [arg as SetName]
        : [];
  if (!sets.length) {
    console.error("Say which set: temperaments, houses, elements or all.");
    process.exit(1);
  }
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    console.error("OPENAI_API_KEY isn't set in .env.local.");
    process.exit(1);
  }
  const client = new OpenAI({ apiKey });
  for (const set of sets) await generateSet(client, set);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
