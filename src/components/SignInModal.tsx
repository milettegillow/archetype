"use client";

import { useState, type FormEvent } from "react";
import { Modal } from "@/components/Modal";
import { createClient } from "@/lib/supabase/client";

export function SignInModal({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [failed, setFailed] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("sending");
    setFailed(false);
    try {
      const { error } = await createClient().auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) throw error;
      setStatus("sent");
    } catch {
      setStatus("idle");
      setFailed(true);
    }
  }

  return (
    <Modal title="Save your profile" onClose={onClose}>
      {status === "sent" ? (
        <div className="flex flex-col items-start gap-4">
          <p role="status">Check your email</p>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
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
          {failed ? (
            <p role="alert">That didn&apos;t send. Try again.</p>
          ) : null}
          <div className="flex gap-3">
            <button
              type="submit"
              className="btn"
              disabled={status === "sending"}
            >
              Send link
            </button>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
