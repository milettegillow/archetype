"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { saveBigFive } from "@/app/actions";
import { BigFiveModal } from "@/components/BigFiveModal";
import { Panel } from "@/components/Panel";
import { SignInModal } from "@/components/SignInModal";
import { UploadModal } from "@/components/UploadModal";
import {
  Bulb,
  ColourDial,
  Gauge,
  LeverToggle,
  Porthole,
  Tube,
} from "@/components/instruments";
import {
  BIG_FIVE_TRAITS,
  parseBigFive,
  scaleMax,
  type BigFiveValue,
} from "@/lib/bigFive";
import {
  EMPTY_OTHER_RESULTS,
  OTHER_TESTS,
  collectOtherResults,
  type OtherResults,
} from "@/lib/otherTests";
import { clearPending, readPending, writePending } from "@/lib/pending";
import { createClient } from "@/lib/supabase/client";
import { DERIVED_SYSTEMS } from "@/lib/systems";
import type { TestId } from "@/lib/tests";

const SPIRIT_PICKS = ["Animal", "Dog", "Creature"];

type Account = { id: string; email: string | null } | null;
type OpenModal = "none" | "bigFive" | "signIn" | "upload";

export function Dashboard() {
  const [account, setAccount] = useState<Account>(null);
  const [bigFive, setBigFive] = useState<BigFiveValue | null>(null);
  const [otherResults, setOtherResults] = useState<OtherResults>(EMPTY_OTHER_RESULTS);
  const [modal, setModal] = useState<OpenModal>("none");
  const [draft, setDraft] = useState<BigFiveValue | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [uploadTest, setUploadTest] = useState<TestId>("big_five");
  const handledUserId = useRef<string | null>(null);

  const refreshResults = useCallback(async (userId: string) => {
    const { data, error } = await createClient()
      .from("system_results")
      .select("system, value, updated_at")
      .eq("user_id", userId);
    if (error || !data) return;

    setOtherResults(collectOtherResults(data));
    const row = data.find((r) => r.system === "big_five");
    const value = row ? parseBigFive(row.value) : null;
    if (value) setBigFive(value);
  }, []);

  const loadForUser = useCallback(async (userId: string) => {
    if (handledUserId.current === userId) return;
    handledUserId.current = userId;

    // Pick up whatever they were doing before signing in.
    const pending = readPending();
    if (pending?.system === "open_upload") {
      clearPending();
      setUploadTest(pending.test);
      setModal("upload");
    } else if (pending?.system === "big_five") {
      const result = await saveBigFive(pending.value);
      if (result.ok) {
        clearPending();
      } else {
        setDraft(pending.value);
        setSaveFailed(true);
        setModal("bigFive");
      }
    }

    await refreshResults(userId);
  }, [refreshResults]);

  useEffect(() => {
    const supabase = createClient();

    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return;
      setAccount({ id: user.id, email: user.email ?? null });
      void loadForUser(user.id);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        handledUserId.current = null;
        setAccount(null);
        setBigFive(null);
        setOtherResults(EMPTY_OTHER_RESULTS);
      } else if (session?.user && event === "SIGNED_IN") {
        setAccount({ id: session.user.id, email: session.user.email ?? null });
        void loadForUser(session.user.id);
      }
    });

    return () => subscription.subscription.unsubscribe();
  }, [loadForUser]);

  async function handleSaveBigFive(value: BigFiveValue) {
    setSaveFailed(false);

    if (!account) {
      writePending({ system: "big_five", value });
      setBigFive(value);
      setModal("signIn");
      return;
    }

    setSaving(true);
    try {
      const result = await saveBigFive(value);
      if (result.ok) {
        setBigFive(result.value);
        setDraft(null);
        setModal("none");
      } else if (result.reason === "signed_out") {
        writePending({ system: "big_five", value });
        setBigFive(value);
        setModal("signIn");
      } else {
        setDraft(value);
        setSaveFailed(true);
      }
    } catch {
      setDraft(value);
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    await createClient().auth.signOut();
  }

  function openUpload(test: TestId) {
    setUploadTest(test);
    if (!account) {
      writePending({ system: "open_upload", test });
      setModal("signIn");
      return;
    }
    setModal("upload");
  }

  function openBigFive() {
    setDraft(bigFive);
    setSaveFailed(false);
    setModal("bigFive");
  }

  const bigFiveFilled = bigFive !== null;
  const max = bigFive ? scaleMax(bigFive.scale) : 100;

  const takeTest = (
    <a
      key="take"
      className="btn"
      href="https://bigfive-test.com"
      target="_blank"
      rel="noopener noreferrer"
    >
      Take the test
    </a>
  );
  const upload = (
    <button key="upload" type="button" className="btn" onClick={() => openUpload("big_five")}>
      Upload a result
    </button>
  );
  const typeIt = (
    <button key="type" type="button" className="btn" onClick={openBigFive}>
      {bigFiveFilled ? "Edit" : "Type it in"}
    </button>
  );

  return (
    <main className="mx-auto flex w-full max-w-[1344px] flex-col gap-4 p-6">
      <header className="flex min-h-12 flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-[32px] font-bold leading-none text-bronze">
          archetype
        </h1>
        <div className="flex flex-wrap items-center gap-4">
          {account ? (
            <div className="flex items-center gap-3">
              <span className="text-ink">{account.email}</span>
              <button type="button" className="link-btn" onClick={handleSignOut}>
                Sign out
              </button>
            </div>
          ) : null}
          <div className="flex items-center gap-3">
            <span id="deck-label" className="text-ink">
              Your deck
            </span>
            <LeverToggle labelId="deck-label" />
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel title="Big Five" active settled={bigFiveFilled} className="lg:col-span-2">
          <div className="flex flex-wrap justify-around gap-x-4 gap-y-6">
            {BIG_FIVE_TRAITS.map(({ key, label }) => (
              <Tube key={key} label={label} value={bigFive ? bigFive[key] : null} max={max} />
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            {bigFiveFilled ? [typeIt, upload, takeTest] : [takeTest, upload, typeIt]}
          </div>

          <div
            role="group"
            aria-labelledby="other-tests-label"
            className="mt-[14px] flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-bronze-deep pt-[14px]"
          >
            <span id="other-tests-label" className="text-ink">
              Other tests
            </span>
            {[
              ...OTHER_TESTS.map(({ system, name }) => ({
                key: system,
                name,
                result: otherResults.known[system] ?? null,
              })),
              { key: "other", name: "Other", result: otherResults.other?.name ?? null },
            ].map(({ key, name, result }) => (
              <button
                key={key}
                type="button"
                className="test-btn"
                onClick={() => openUpload(key as TestId)}
                aria-label={result ? `${name}: ${result}` : name}
              >
                <span aria-hidden className={`socket ${result ? "socket-lit" : ""}`} />
                <span className="test-btn-name">{result ?? name}</span>
              </button>
            ))}
          </div>
        </Panel>

        <Panel title="Colour pie" active>
          <div className="flex flex-col items-center gap-3">
            <ColourDial displaySize={170} />
            <button type="button" className="btn">
              Start
            </button>
          </div>
        </Panel>

        <Panel title="Readings" className="lg:col-span-2">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {DERIVED_SYSTEMS.map((system) => (
              <Gauge key={system.id} name={system.name} />
            ))}
          </div>
        </Panel>

        <Panel title="Spirit picks">
          <div className="flex flex-wrap justify-around gap-4">
            {SPIRIT_PICKS.map((pick) => (
              <Porthole key={pick} label={pick} />
            ))}
          </div>
        </Panel>

        <Panel title="Six defining traits" className="lg:col-span-3">
          <div className="flex flex-wrap items-center gap-6">
            <div className="flex flex-wrap gap-3">
              {Array.from({ length: 6 }, (_, i) => (
                <Bulb key={i} />
              ))}
            </div>
            <div className="flex h-9 min-w-[220px] flex-1 items-center rounded-[10px] border-2 border-dashed border-bronze-edge bg-well px-4">
              <h3 className="text-[16px] leading-none text-ink">Characters</h3>
            </div>
          </div>
        </Panel>
      </div>

      {modal === "bigFive" ? (
        <BigFiveModal
          initial={draft}
          saving={saving}
          failed={saveFailed}
          onSave={handleSaveBigFive}
          onClose={() => setModal("none")}
        />
      ) : null}
      {modal === "upload" && account ? (
        <UploadModal
          test={uploadTest}
          userId={account.id}
          onSaved={() => void refreshResults(account.id)}
          onClose={() => setModal("none")}
        />
      ) : null}
      {modal === "signIn" ? <SignInModal onClose={() => setModal("none")} /> : null}
    </main>
  );
}
