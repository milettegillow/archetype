import "server-only";
import OpenAI from "openai";

/** Server-side OpenAI client. Null when OPENAI_API_KEY isn't set. */
export const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;
