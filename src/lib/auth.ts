/** Digits in the emailed sign-in code, as Supabase currently sends it. Auto-submits at this length. */
export const OTP_LENGTH = 8;

/** The code input takes up to this many digits. */
export const OTP_MAX = 10;

/** "Sign in" accepts any length in this range, in case the Supabase setting changes. */
export const OTP_MIN = 6;

export function isValidOtp(code: string) {
  return /^\d+$/.test(code) && code.length >= OTP_MIN && code.length <= OTP_MAX;
}

/** Digits only: drops spaces, dashes and anything else pasted or typed. */
export function cleanOtp(raw: string) {
  return raw.replace(/\D/g, "").slice(0, OTP_MAX);
}
