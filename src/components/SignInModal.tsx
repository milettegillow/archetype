"use client";

import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
} from "react";
import { Modal } from "@/components/Modal";
import { cleanOtp, isValidOtp, OTP_LENGTH, OTP_MAX } from "@/lib/auth";
import { createClient } from "@/lib/supabase/client";

const RESEND_COOLDOWN_MS = 30_000;
const SENT_NOTICE_MS = 3_000;

type Step = "email" | "code";

export function SignInModal({
  title = "Save your profile",
  onClose,
  onSignedIn,
}: {
  /** Heading for the email step. */
  title?: string;
  onClose: () => void;
  /** Called once the code is verified and the session exists. */
  onSignedIn: () => void;
}) {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [codeFailed, setCodeFailed] = useState(false);
  const [coolingDown, setCoolingDown] = useState(false);
  const [sentNotice, setSentNotice] = useState(false);
  const timers = useRef<number[]>([]);
  const codeInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((t) => window.clearTimeout(t));
  }, []);

  function later(fn: () => void, ms: number) {
    timers.current.push(window.setTimeout(fn, ms));
  }

  function startCooldown() {
    setCoolingDown(true);
    later(() => setCoolingDown(false), RESEND_COOLDOWN_MS);
  }

  async function sendCode() {
    // The link in the same email still works, through /auth/callback.
    const { error } = await createClient().auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) throw error;
  }

  async function handleEmail(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSending(true);
    setSendFailed(false);
    try {
      await sendCode();
      setCode("");
      setCodeFailed(false);
      setStep("code");
      startCooldown();
    } catch {
      setSendFailed(true);
    } finally {
      setSending(false);
    }
  }

  async function resend() {
    if (coolingDown) return;
    setSendFailed(false);
    startCooldown();
    try {
      await sendCode();
      setSentNotice(true);
      later(() => setSentNotice(false), SENT_NOTICE_MS);
    } catch {
      setSendFailed(true);
    }
  }

  async function verify(token: string) {
    if (verifying || !isValidOtp(token)) return;
    setVerifying(true);
    setCodeFailed(false);
    try {
      const { data, error } = await createClient().auth.verifyOtp({
        email: email.trim(),
        token,
        type: "email",
      });
      if (error || !data.session) throw error ?? new Error("no session");
      onSignedIn();
    } catch {
      setCodeFailed(true);
      setVerifying(false);
      codeInput.current?.focus();
    }
  }

  function changeCode(raw: string) {
    const next = cleanOtp(raw);
    setCode(next);
    setCodeFailed(false);
    // Longer or shorter codes still work with the button.
    if (next.length === OTP_LENGTH) void verify(next);
  }

  function pasteCode(e: ClipboardEvent<HTMLInputElement>) {
    // Pasted codes can carry spaces or dashes, which maxLength would otherwise cut short.
    e.preventDefault();
    changeCode(e.clipboardData.getData("text"));
  }

  if (step === "code") {
    return (
      <Modal title="Enter your code" onClose={onClose}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void verify(code);
          }}
        >
          <p>
            We sent it to {email.trim()}. If it&apos;s not there, check your
            junk folder.
          </p>
          <label htmlFor="signin-code" className="sr-only">
            Code
          </label>
          <input
            ref={codeInput}
            id="signin-code"
            className="field h-14 text-center indent-[0.3em] font-display text-[24px] tracking-[0.3em] md:indent-[0.35em] md:text-[28px] md:tracking-[0.35em]"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={OTP_MAX}
            autoFocus
            value={code}
            disabled={verifying}
            aria-invalid={codeFailed || undefined}
            onChange={(e) => changeCode(e.target.value)}
            onPaste={pasteCode}
          />
          {codeFailed ? (
            <p role="alert">
              That code didn&apos;t work. Check it or send a new one.
            </p>
          ) : null}
          {sendFailed ? (
            <p role="alert">That didn&apos;t send. Try again.</p>
          ) : null}
          <div>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={verifying || !isValidOtp(code)}
            >
              Sign in
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <button
              type="button"
              className="link-btn"
              disabled={coolingDown}
              onClick={resend}
            >
              Send a new code
            </button>
            {sentNotice ? <span role="status">Sent</span> : null}
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                setStep("email");
                setCode("");
                setCodeFailed(false);
                setSendFailed(false);
              }}
            >
              Use a different email
            </button>
          </div>
        </form>
      </Modal>
    );
  }

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={handleEmail} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor="signin-email">Email</label>
          <input
            id="signin-email"
            type="email"
            required
            autoComplete="email"
            autoFocus
            className="field"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        {sendFailed ? (
          <p role="alert">That didn&apos;t send. Try again.</p>
        ) : null}
        <div className="flex gap-3">
          <button type="submit" className="btn btn-primary" disabled={sending}>
            Send code
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Modal>
  );
}
