"use client";

import { OUT_OF_STEAM } from "@/lib/display";
import { useRef, useState, type DragEvent, type FormEvent } from "react";
import { saveBigFive, saveTestResult } from "@/app/actions";
import { BigFiveForm } from "@/components/BigFiveModal";
import { Modal } from "@/components/Modal";
import { ScoredTestForm } from "@/components/TestForms";
import {
  detailsFromExtraction,
  isScoredTest,
  readDetails,
  type ScoredTest,
  type TestDetails,
} from "@/lib/test-scores";
import type { BigFiveValue } from "@/lib/bigFive";
import { extractedName, mainResult, type Extracted } from "@/lib/extraction";
import { createClient } from "@/lib/supabase/client";
import {
  TEST_LINKS,
  TEST_NAMES,
  uploadHeading,
  type OtherTestId,
  type TestId,
} from "@/lib/tests";

const MAX_BYTES = 10 * 1024 * 1024;
const EXTENSIONS: Record<string, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};
const ACCEPT =
  ".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp";

const MESSAGES = {
  reading: "Reading your result…",
  limit: "That's enough uploads for today. Try again tomorrow.",
  steam: OUT_OF_STEAM,
  failed: "That didn't work. Try another file.",
  saveFailed: "That didn't save. Try again.",
} as const;

type Message = keyof typeof MESSAGES | null;
type Step =
  | { kind: "choose" }
  | { kind: "confirm"; uploadId: string; extracted: Extracted }
  | { kind: "mismatch"; uploadId: string; extracted: Extracted }
  | { kind: "not_result" }
  | { kind: "edit" };

type Props = {
  test: TestId;
  userId: string;
  /** Open straight on the typed form, filled in from this saved value. */
  editing?: unknown;
  onSaved: () => void;
  onClose: () => void;
};

function fileExtension(file: File) {
  return EXTENSIONS[file.type] ?? null;
}

export function UploadModal({
  test,
  userId,
  editing,
  onSaved,
  onClose,
}: Props) {
  const [step, setStep] = useState<Step>(
    editing !== undefined && isScoredTest(test)
      ? { kind: "edit" }
      : { kind: "choose" },
  );
  const [file, setFile] = useState<File | null>(null);
  const [keepFile, setKeepFile] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const expectedName = TEST_NAMES[test];
  const reading = message === "reading";

  function chooseFile(next: File | null) {
    setMessage(null);
    if (!next) return setFile(null);
    if (!fileExtension(next) || next.size > MAX_BYTES) {
      setFile(null);
      setMessage("failed");
      return;
    }
    setFile(next);
  }

  function reset() {
    setStep({ kind: "choose" });
    setFile(null);
    setMessage(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function readIt() {
    if (!file) return;
    const ext = fileExtension(file);
    if (!ext) return setMessage("failed");

    setMessage("reading");
    try {
      const supabase = createClient();
      const path = `${userId}/${crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("uploads")
        .upload(path, file, { contentType: file.type });
      if (uploadError) throw uploadError;

      const { data: row, error: insertError } = await supabase
        .from("uploads")
        .insert({
          user_id: userId,
          storage_path: path,
          keep_file: keepFile,
          test_type: test,
        })
        .select("id")
        .single();
      if (insertError || !row) throw insertError;

      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uploadId: row.id }),
      });
      if (res.status === 429) return setMessage("limit");
      if (res.status === 503) return setMessage("steam");
      if (!res.ok) return setMessage("failed");

      const extracted = (await res.json()) as Extracted;
      setMessage(null);
      if (extracted.test_type === "not_a_result")
        setStep({ kind: "not_result" });
      else if (extracted.test_type === test)
        setStep({ kind: "confirm", uploadId: row.id, extracted });
      else setStep({ kind: "mismatch", uploadId: row.id, extracted });
    } catch {
      setMessage("failed");
    }
  }

  async function run(save: () => Promise<{ ok: boolean }>) {
    setBusy(true);
    setMessage(null);
    try {
      const result = await save();
      if (result.ok) {
        onSaved();
        onClose();
      } else {
        setMessage("saveFailed");
      }
    } catch {
      setMessage("saveFailed");
    } finally {
      setBusy(false);
    }
  }

  const saveBigFiveValue = (value: BigFiveValue, uploadId?: string) =>
    run(() => saveBigFive(value, uploadId));

  const saveOther = (
    t: OtherTestId,
    result: string,
    name?: string,
    uploadId?: string,
  ) => run(() => saveTestResult({ test: t, result, name, uploadId }));

  const saveScored = <T extends ScoredTest>(
    t: T,
    details: TestDetails[T],
    uploadId?: string,
  ) => run(() => saveTestResult({ test: t, details, uploadId }));

  function saveMismatch(uploadId: string, e: Extracted) {
    if (e.test_type === "big_five") {
      if (!e.big_five) return setMessage("saveFailed");
      return saveBigFiveValue(e.big_five, uploadId);
    }
    if (e.test_type === "not_a_result") return;
    if (isScoredTest(e.test_type)) {
      const details = detailsFromExtraction(e, e.test_type);
      if (!details) return setMessage("saveFailed");
      return saveScored(e.test_type, details, uploadId);
    }
    const result = mainResult(e, e.test_type);
    if (!result) return setMessage("saveFailed");
    return saveOther(
      e.test_type,
      result,
      e.test_type === "other" ? e.test_name : undefined,
      uploadId,
    );
  }

  const messageLine = message ? (
    <p role={message === "reading" ? "status" : "alert"}>{MESSAGES[message]}</p>
  ) : null;

  return (
    <Modal
      title={
        step.kind === "edit"
          ? `Your ${TEST_NAMES[test]} result`
          : uploadHeading(test)
      }
      onClose={onClose}
    >
      {step.kind === "edit" && isScoredTest(test) ? (
        <ScoredTestForm
          test={test}
          initial={readDetails(test, editing)}
          busy={busy}
          message={messageLine}
          onSave={(details) => saveScored(test, details)}
          secondary={{ label: "Cancel", onClick: onClose }}
        />
      ) : null}

      {step.kind === "choose" ? (
        <div className="flex flex-col gap-4">
          {test !== "big_five" && TEST_LINKS[test] ? (
            <a
              className="btn self-start"
              href={TEST_LINKS[test]}
              target="_blank"
              rel="noopener"
            >
              Take the test
            </a>
          ) : null}
          <label
            onDragOver={(e: DragEvent) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e: DragEvent) => {
              e.preventDefault();
              setDragging(false);
              chooseFile(e.dataTransfer.files?.[0] ?? null);
            }}
            className={`well flex min-h-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-[10px] border-dashed px-4 py-5 text-center focus-within:outline focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-bronze ${
              dragging ? "border-bronze" : ""
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPT}
              className="sr-only"
              onChange={(e) => chooseFile(e.target.files?.[0] ?? null)}
            />
            <span className={file ? "text-bronze" : "text-ink"}>
              {file ? file.name : "Drop a file or choose one"}
            </span>
          </label>

          <label className="flex cursor-pointer items-center gap-2 self-start">
            <input
              type="checkbox"
              checked={keepFile}
              onChange={(e) => setKeepFile(e.target.checked)}
              className="h-5 w-5 accent-[#e0ac68]"
            />
            Keep this file
          </label>

          {messageLine}

          <div className="flex gap-3">
            <button
              type="button"
              className="btn"
              disabled={!file || reading}
              onClick={readIt}
            >
              Read it
            </button>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
          </div>

          {isScoredTest(test) ? (
            <section
              aria-labelledby="typed-heading"
              className="flex flex-col gap-3 border-t border-bronze-deep pt-4"
            >
              <h3 id="typed-heading" className="text-ink">
                Or type your result
              </h3>
              <ScoredTestForm
                test={test}
                initial={null}
                busy={busy}
                onSave={(details) => saveScored(test, details)}
              />
            </section>
          ) : test === "other" ? (
            <TypedResult
              test={test}
              busy={busy}
              onSave={(result, name) => saveOther(test, result, name)}
            />
          ) : null}
        </div>
      ) : null}

      {step.kind === "confirm" && step.extracted.test_type === "big_five" ? (
        <BigFiveForm
          initial={step.extracted.big_five}
          saving={busy}
          message={message ? MESSAGES[message] : null}
          onSave={(value) => saveBigFiveValue(value, step.uploadId)}
          onCancel={reset}
          cancelLabel="Try another file"
        />
      ) : null}

      {step.kind === "confirm" && isScoredTest(test) ? (
        <ScoredTestForm
          test={test}
          initial={detailsFromExtraction(step.extracted, test)}
          busy={busy}
          message={messageLine}
          onSave={(details) => saveScored(test, details, step.uploadId)}
          secondary={{ label: "Try another file", onClick: reset }}
        />
      ) : null}

      {step.kind === "confirm" && test === "other" ? (
        <ConfirmResult
          test={test}
          extracted={step.extracted}
          busy={busy}
          messageLine={messageLine}
          onSave={(result, name) =>
            saveOther(test, result, name, step.uploadId)
          }
          onRetry={reset}
        />
      ) : null}

      {step.kind === "mismatch" ? (
        <div className="flex flex-col gap-4">
          <p>
            {test === "other"
              ? `This is ${extractedName(step.extracted)}.`
              : `This is ${extractedName(step.extracted)}, not ${expectedName}.`}
          </p>
          {messageLine}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => saveMismatch(step.uploadId, step.extracted)}
            >
              Save it as {extractedName(step.extracted)}
            </button>
            <button type="button" className="btn" onClick={reset}>
              Try another file
            </button>
          </div>
        </div>
      ) : null}

      {step.kind === "not_result" ? (
        <div className="flex flex-col gap-4">
          <p>That doesn&apos;t look like a test result.</p>
          <div>
            <button type="button" className="btn" onClick={reset}>
              Try another file
            </button>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}

/* Typed result, shown under the drop zone for the other tests --------------- */

function TypedResult({
  test,
  busy,
  onSave,
}: {
  test: OtherTestId;
  busy: boolean;
  onSave: (result: string, name?: string) => void;
}) {
  const [result, setResult] = useState("");
  const [name, setName] = useState("");
  const [invalid, setInvalid] = useState(false);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const r = result.trim();
    const n = name.trim();
    if (!r || (test === "other" && !n)) return setInvalid(true);
    setInvalid(false);
    onSave(r, test === "other" ? n : undefined);
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="flex flex-col gap-3 border-t border-bronze-deep pt-4"
    >
      {test === "other" ? (
        <div className="flex flex-col gap-1">
          <label htmlFor="typed-test-name">Test name</label>
          <input
            id="typed-test-name"
            className="field"
            maxLength={80}
            value={name}
            aria-invalid={invalid && !name.trim() ? true : undefined}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
      ) : null}
      <div className="flex flex-col gap-1">
        <label htmlFor="typed-result">Or type your result</label>
        <div className="flex gap-3">
          <input
            id="typed-result"
            className="field"
            maxLength={120}
            value={result}
            aria-invalid={invalid && !result.trim() ? true : undefined}
            onChange={(e) => setResult(e.target.value)}
          />
          <button type="submit" className="btn" disabled={busy}>
            Save
          </button>
        </div>
      </div>
      {invalid ? <p className="text-bronze">Fill this in to save it.</p> : null}
    </form>
  );
}

/* Confirm step for the other tests ------------------------------------------- */

function ConfirmResult({
  test,
  extracted,
  busy,
  messageLine,
  onSave,
  onRetry,
}: {
  test: OtherTestId;
  extracted: Extracted;
  busy: boolean;
  messageLine: React.ReactNode;
  onSave: (result: string, name?: string) => void;
  onRetry: () => void;
}) {
  const [result, setResult] = useState(mainResult(extracted, test) ?? "");
  const [name, setName] = useState(extracted.test_name);
  const [invalid, setInvalid] = useState(false);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!result.trim() || (test === "other" && !name.trim()))
      return setInvalid(true);
    setInvalid(false);
    onSave(result.trim(), test === "other" ? name.trim() : undefined);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      {test === "other" ? (
        <div className="flex flex-col gap-1">
          <label htmlFor="confirm-test-name">Test name</label>
          <input
            id="confirm-test-name"
            className="field"
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
      ) : null}
      <div className="flex flex-col gap-1">
        <label htmlFor="confirm-result">
          {test === "other" ? "Result" : `${TEST_NAMES[test]} result`}
        </label>
        <input
          id="confirm-result"
          className="field"
          maxLength={120}
          value={result}
          onChange={(e) => setResult(e.target.value)}
        />
      </div>
      {invalid ? <p className="text-bronze">Fill this in to save it.</p> : null}
      {messageLine}
      <div className="flex gap-3">
        <button type="submit" className="btn" disabled={busy}>
          Save
        </button>
        <button type="button" className="btn" onClick={onRetry}>
          Try another file
        </button>
      </div>
    </form>
  );
}
