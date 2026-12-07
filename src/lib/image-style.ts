/** The house style for every generated image. {subject} is replaced. */
export const IMAGE_STYLE =
  "Vintage engraving illustration of {subject}, centred portrait, fine etched linework, warm bronze and sepia tones on a plain dark brown background, soft vignette, no text, no border, no frame.";

export function imagePrompt(subject: string) {
  return IMAGE_STYLE.replace("{subject}", subject);
}

/** Generated images are stored and shown at this size, in pixels. */
export const IMAGE_SIZE = 384;
