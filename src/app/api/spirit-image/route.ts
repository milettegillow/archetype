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

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

function obj(x: unknown): Record<string, unknown> {
  return x && typeof x === "object" && !Array.isArray(x)
    ? (x as Record<string, unknown>)
    : {};
}

/**
 * The image for one of the user's own spirit picks. Cached in storage by
 * name, so each animal, breed or creature is only ever generated once. When
 * there's no image to give (over the cap, no key, out of credit), returns
 * { url: null } and the dashboard keeps the plain porthole.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail(401, "signed_out");

  let kind: Kind;
  try {
    const body = (await request.json()) as { kind?: unknown };
    if (!KINDS.includes(body.kind as Kind)) return fail(400, "failed");
    kind = body.kind as Kind;
  } catch {
    return fail(400, "failed");
  }

  // Only the user's own saved result (row-level security applies).
  const { data: row } = await supabase
    .from("system_results")
    .select("value")
    .eq("user_id", user.id)
    .eq("system", kind)
    .maybeSingle();
  const value = obj(row?.value);
  const name = String((kind === "dog" ? value.breed : value.name) ?? "").trim();
  const slug = slugify(name);
  if (!slug) return fail(404, "no_result");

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
    if (error) console.error("spirit-image: saving the URL failed", error);
  };

  // Already generated, for anyone: free.
  const { data: existing } = await storage.list(kind, {
    search: `${slug}.webp`,
    limit: 1,
  });
  if (existing?.some((f) => f.name === `${slug}.webp`)) {
    await remember();
    return NextResponse.json({ url });
  }

  if (!openai) return NextResponse.json({ url: null });
  const usage = await checkUsage(user.id, "image", DAILY_LIMIT);
  if (usage !== "ok") return NextResponse.json({ url: null });

  let image: Buffer;
  try {
    image = await generateImage(
      openai,
      kind === "dog" ? `a ${name} dog` : `a ${name}`,
    );
  } catch (err) {
    if (!isOpenAIBillingError(err))
      console.error("spirit-image: generation failed", err);
    return NextResponse.json({ url: null });
  }
  await logUsage(user.id, "image");

  const { error: uploadError } = await storage.upload(path, image, {
    contentType: "image/webp",
    upsert: true,
  });
  if (uploadError) {
    console.error("spirit-image: upload failed", uploadError);
    return NextResponse.json({ url: null });
  }
  await remember();
  return NextResponse.json({ url });
}
