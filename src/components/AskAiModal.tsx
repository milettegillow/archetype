"use client";

import { useState, type FormEvent } from "react";
import { saveLlmImport } from "@/app/actions";
import { Modal } from "@/components/Modal";
import { LLM_IMPORT_MAX, LLM_IMPORT_PROMPT } from "@/lib/llm-import";

type Props = {
  saved: string;
  onSaved: () => void;
  onClose: () => void;
};

export function AskAiModal({ saved, onSaved, onClose }: Props) {
  const [reply, setReply] = useState(saved);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<
    "saved" | "failed" | "copyFailed" | null
  >(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(LLM_IMPORT_PROMPT);
      setCopied(true);
      setMessage(null);
    } catch {
      setMessage("copyFailed");
    }
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!reply.trim() || busy) return;
    setBusy(true);
    setMessage(null);
    const result = await saveLlmImport(reply).catch(() => ({ ok: false }));
    setBusy(false);
    if (result.ok) {
      setMessage("saved");
      onSaved();
    } else setMessage("failed");
  }

  return (
    <Modal title="Ask your AI" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor="ask-ai-prompt">The prompt</label>
          <textarea
            id="ask-ai-prompt"
            className="field h-auto min-h-[150px] resize-none py-2 leading-snug"
            readOnly
            value={LLM_IMPORT_PROMPT}
            onFocus={(e) => e.currentTarget.select()}
          />
          <div className="flex items-center gap-3">
            <button type="button" className="btn" onClick={copy}>
              Copy
            </button>
            {copied ? <p role="status">Copied.</p> : null}
            {message === "copyFailed" ? (
              <p role="alert">
                That didn&apos;t copy. Select the text instead.
              </p>
            ) : null}
          </div>
        </div>
        <form onSubmit={save} className="flex flex-col gap-2">
          <label htmlFor="ask-ai-reply">Paste the reply</label>
          <textarea
            id="ask-ai-reply"
            className="field h-auto min-h-[150px] resize-y py-2 leading-snug"
            maxLength={LLM_IMPORT_MAX}
            value={reply}
            onChange={(e) => {
              setReply(e.target.value);
              if (message === "saved") setMessage(null);
            }}
          />
          <div className="flex items-center gap-3">
            <button
              type="submit"
              className="btn"
              disabled={busy || !reply.trim()}
            >
              Save
            </button>
            {message === "saved" ? <p role="status">Saved.</p> : null}
            {message === "failed" ? (
              <p role="alert">That didn&apos;t save. Try again.</p>
            ) : null}
          </div>
        </form>
      </div>
    </Modal>
  );
}
