import "server-only";
import Anthropic from "@anthropic-ai/sdk";

export const MODEL = "claude-sonnet-5-5";
export const HAIKU = "claude-haiku-5-5";

export const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

/** Out of credit or another billing problem on the Anthropic account. */
export function isBillingError(err: unknown) {
  return (
    err instanceof Anthropic.APIError &&
    (err.status === 402 || err.type === "billing_error")
  );
}
