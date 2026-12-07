import type OpenAI from "openai";
import sharp from "sharp";
import { IMAGE_SIZE, imagePrompt } from "@/lib/image-style";

/** OpenAI's current image model, per the openai package's own examples. */
export const IMAGE_MODEL = "gpt-image-2.6-flare";

/**
 * Generates one square image of `subject` in the house style and returns it
 * as a 384 × 384 WebP. Used by /api/spirit-image and the temperaments script.
 */
export async function generateImage(
  client: OpenAI,
  subject: string,
): Promise<Buffer> {
  const response = await client.images.generate({
    model: IMAGE_MODEL,
    prompt: imagePrompt(subject),
    size: "1024x1024",
    quality: "medium",
    n: 1,
  });
  const b64 = response.data?.[0]?.b64_json;
  if (!b64) throw new Error("No image returned");
  return sharp(Buffer.from(b64, "base64"))
    .resize(IMAGE_SIZE, IMAGE_SIZE, { fit: "cover" })
    .webp({ quality: 82 })
    .toBuffer();
}

/** True for errors that mean the account is out of credit or over quota. */
export function isOpenAIBillingError(err: unknown) {
  const e = err as {
    status?: number;
    code?: string;
    error?: { code?: string };
  };
  const code = e?.code ?? e?.error?.code;
  return (
    e?.status === 402 ||
    code === "insufficient_quota" ||
    code === "billing_hard_limit_reached"
  );
}
