/**
 * Generates the four temperament images once, for committing to the repo.
 * Run: npx tsx scripts/generate-temperaments.ts
 * Reads OPENAI_API_KEY from .env.local. Skips any image that already exists.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import OpenAI from "openai";
import { generateImage } from "../src/lib/image-gen";

process.loadEnvFile?.(".env.local");

const SUBJECTS = {
  sanguine:
    "a cheerful figure laughing and raising a cup, in the style of a medieval humours woodcut",
  choleric:
    "a fierce, determined figure with a clenched fist, in the style of a medieval humours woodcut",
  melancholic:
    "a pensive figure resting their head on one hand, reading, in the style of a medieval humours woodcut",
  phlegmatic:
    "a serene figure sitting calmly by still water, in the style of a medieval humours woodcut",
} as const;

async function main() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    console.error("OPENAI_API_KEY isn't set in .env.local.");
    process.exit(1);
  }
  const client = new OpenAI({ apiKey });
  const dir = path.join(process.cwd(), "public", "temperaments");
  mkdirSync(dir, { recursive: true });

  for (const [name, subject] of Object.entries(SUBJECTS)) {
    const file = path.join(dir, `${name}.webp`);
    if (existsSync(file)) {
      console.log(`${name}: already there, skipped`);
      continue;
    }
    console.log(`${name}: generating…`);
    writeFileSync(file, await generateImage(client, subject));
    console.log(`${name}: saved`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
