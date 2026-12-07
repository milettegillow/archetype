import { NextResponse } from "next/server";
import { generateImage, isOpenAIBillingError } from "@/lib/image-gen";
import { openai } from "@/lib/openai";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/tests";
import { checkUsage, logUsage } from "@/lib/usage";

export const maxDuration = 120;

const BUCKET = "spirit-images";
const DAILY_LIMIT = 6;
const KINDS = ["animal", "dog", "creature"] as const;
type Kind = (typeof KINDS)[number];

/** Logs a failure and returns its message for the porthole to show. */
function failWith(status: number, message: string, err?: unknown) {
  const detail = err instanceof Error ? err.message : err ? String(err) : "";
  const error = detail ? `${message}: ${detail}` : message;
  console.error(`[spirit-image] ${error}`);
  return NextResponse.json({ url: null, error }, { status });
}

function obj(x: unknown): Record<string, unknown> {
  return x && typeof x === "object" && !Array.isArray(x)
    ? (x as Record<string, unknown>)
    : {};
}

/**
 * The image for one of the user's own spirit picks. Cached in storage by
 * name, so each animal, breed or creature is only ever generated once. When
 * there's no image to give, returns { url: null, error } with the reason,
 * which is also logged.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return failWith(401, "not signed in");

  let kind: Kind;
  try {
    const body = (await request.json()) as { kind?: unknown };
    if (!KINDS.includes(body.kind as Kind))
      return failWith(400, "unknown spirit kind");
    kind = body.kind as Kind;
  } catch {
    return failWith(400, "unknown spirit kind");
  }

  // Only the user's own saved result (row-level security applies).
  const { data: row, error: readError } = await supabase
    .from("system_results")
    .select("value")
    .eq("user_id", user.id)
    .eq("system", kind)
    .maybeSingle();
  if (readError)
    return failWith(
      500,
      `reading the ${kind} result failed`,
      readError.message,
    );
  const value = obj(row?.value);
  const name = String((kind === "dog" ? value.breed : value.name) ?? "").trim();
  const slug = slugify(name);
  if (!slug) return failWith(404, `no ${kind} result to draw`);

  const admin = createAdminClient();
  const storage = admin.storage.from(BUCKET);
  const path = `${kind}/${slug}.webp`;
  const url = storage.getPublicUrl(path).data.publicUrl;

  // Saves the URL on the user's row so later page loads need no call. Leaves
  // updated_at alone: an image isn't a new result.
  const remember = async () => {
    if (value.image_url === url) return;
    const { error } = await supabase
      .from("system_results")
      .update({ value: { ...value, image_url: url } })
      .eq("user_id", user.id)
      .eq("system", kind);
    if (error)
      console.error(`[spirit-image] saving the URL failed: ${error.message}`);
  };

  // Already generated, for anyone: free.
  const { data: existing, error: listError } = await storage.list(kind, {
    search: `${slug}.webp`,
    limit: 1,
  });
  if (listError)
    return failWith(500, "listing the bucket failed", listError.message);
  if (existing?.some((f) => f.name === `${slug}.webp`)) {
    await remember();
    return NextResponse.json({ url });
  }

  if (!openai) return failWith(503, "OPENAI_API_KEY is not set");
  const usage = await checkUsage(user.id, "image", DAILY_LIMIT);
  if (usage === "error") return failWith(500, "checking usage failed");
  if (usage === "limit") return failWith(429, "daily image limit reached");

  let image: Buffer;
  try {
    image = await generateImage(
      openai,
      kind === "dog" ? `a ${name} dog` : `a ${name}`,
    );
  } catch (err) {
    return failWith(
      isOpenAIBillingError(err) ? 402 : 502,
      isOpenAIBillingError(err)
        ? "OpenAI is out of credit"
        : "OpenAI generation failed",
      err,
    );
  }
  await logUsage(user.id, "image");

  const { error: uploadError } = await storage.upload(path, image, {
    contentType: "image/webp",
    upsert: true,
  });
  if (uploadError)
    return failWith(500, "upload to spirit-images failed", uploadError.message);
  await remember();
  return NextResponse.json({ url });
}
