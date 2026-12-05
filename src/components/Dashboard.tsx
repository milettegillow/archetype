"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { saveBigFive } from "@/app/actions";
import { BigFiveModal } from "@/components/BigFiveModal";
import { ColourPieFlow } from "@/components/ColourPieFlow";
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
  type GaugeReading,
} from "@/components/instruments";
import { BIG_FIVE_TRAITS, readBigFive, type BigFiveValue } from "@/lib/bigFive";
import {
  EMPTY_OTHER_RESULTS,
  OTHER_TESTS,
  collectOtherResults,
  type OtherResults,
} from "@/lib/otherTests";
import { clearPending, readPending, writePending } from "@/lib/pending";
import {
  ALIGNMENTS,
  ELEMENTS,
  EMPTY_DERIVED,
  HOUSES,
  TEMPERAMENTS,
  alignmentLabel,
  capitalise,
  readDerived,
  type Derived,
} from "@/lib/profile";
import { COLOUR_NAMES } from "@/lib/colour-pie-bank";
import {
  clearProgress,
  readColourPie,
  type ColourPieVerdict,
} from "@/lib/colourPie";
import { createClient } from "@/lib/supabase/client";
import { DERIVED_SYSTEMS } from "@/lib/systems";
import type { TestId } from "@/lib/tests";

const DERIVE_MESSAGES = {
  limit: "That's enough readings for today. Try again tomorrow.",
  steam: "Archetype is out of steam for this month. Try again soon.",
  failed: "That didn't work. Try again.",
} as const;

type InputTimes = { bigFive: string | null; colourPie: string | null };
const NO_INPUTS: InputTimes = { bigFive: null, colourPie: null };

function gaugeReading(id: string, d: Derived): GaugeReading | null {
  switch (id) {
    case "house":
      return d.house
        ? {
            index: HOUSES.indexOf(d.house.primary),
            count: HOUSES.length,
            result: d.house.primary,
            secondary: d.house.secondary,
          }
        : null;
    case "element":
      return d.element
        ? {
            index: ELEMENTS.indexOf(d.element.primary),
            count: ELEMENTS.length,
            result: capitalise(d.element.primary),
            secondary: capitalise(d.element.secondary),
          }
        : null;
    case "alignment": {
      const a = d.alignment;
      if (!a) return null;
      const index = ALIGNMENTS.findIndex(
        (x) => x.order === a.order && x.moral === a.moral,
      );
      return { index, count: ALIGNMENTS.length, result: alignmentLabel(a) };
    }
    case "temperament":
      return d.temperament
        ? {
            index: TEMPERAMENTS.indexOf(d.temperament.primary),
            count: TEMPERAMENTS.length,
            result: capitalise(d.temperament.primary),
            secondary: capitalise(d.temperament.secondary),
          }
        : null;
    default:
      return null;
  }
}

type Account = { id: string; email: string | null } | null;
type OpenModal = "none" | "bigFive" | "signIn" | "upload";

export function Dashboard() {
  const [account, setAccount] = useState<Account>(null);
  const [bigFive, setBigFive] = useState<BigFiveValue | null>(null);
  const [otherResults, setOtherResults] =
    useState<OtherResults>(EMPTY_OTHER_RESULTS);
  const [modal, setModal] = useState<OpenModal>("none");
  const [draft, setDraft] = useState<BigFiveValue | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [uploadTest, setUploadTest] = useState<TestId>("big_five");
  const [derived, setDerived] = useState<Derived>(EMPTY_DERIVED);
  const [derivedAt, setDerivedAt] = useState<string | null>(null);
  const [inputTimes, setInputTimes] = useState<InputTimes>(NO_INPUTS);
  const [deriving, setDeriving] = useState(false);
  const [deriveError, setDeriveError] = useState<
    keyof typeof DERIVE_MESSAGES | null
  >(null);
  const [colourPie, setColourPie] = useState<ColourPieVerdict | null>(null);
  const [flow, setFlow] = useState<"closed" | "open" | "autoSubmit">("closed");
  const handledUserId = useRef<string | null>(null);

  const refreshResults = useCallback(async (userId: string) => {
    const supabase = createClient();
    const [{ data, error }, { data: traitsRow }] = await Promise.all([
      supabase
        .from("system_results")
        .select("system, value, updated_at")
        .eq("user_id", userId),
      supabase
        .from("traits")
        .select("traits, derived_at")
        .eq("user_id", userId)
        .maybeSingle(),
    ]);
    if (error || !data) return;

    setOtherResults(collectOtherResults(data));
    const bigFiveRow = data.find((r) => r.system === "big_five");
    const colourPieRow = data.find((r) => r.system === "colour_pie");
    const value = bigFiveRow ? readBigFive(bigFiveRow.value) : null;
    if (value) setBigFive(value);

    setColourPie(colourPieRow ? readColourPie(colourPieRow.value) : null);
    setInputTimes({
      bigFive: bigFiveRow?.updated_at ?? null,
      colourPie: colourPieRow?.updated_at ?? null,
    });
    setDerived(readDerived(data, traitsRow?.traits));
    setDerivedAt(traitsRow?.derived_at ?? null);
  }, []);

  const loadForUser = useCallback(
    async (userId: string) => {
      if (handledUserId.current === userId) return;
      handledUserId.current = userId;

      // Pick up whatever they were doing before signing in.
      const pending = readPending();
      if (pending?.system === "colour_pie_submit") {
        clearPending();
        setFlow("autoSubmit");
      } else if (pending?.system === "open_upload") {
        clearPending();
        setUploadTest(pending.test);
        setModal("upload");
      } else if (pending?.system === "big_five") {
        const result = await saveBigFive(
          readBigFive(pending.value) ?? pending.value,
        );
        if (result.ok) {
          clearPending();
        } else {
          setDraft(readBigFive(pending.value));
          setSaveFailed(true);
          setModal("bigFive");
        }
      }

      await refreshResults(userId);
    },
    [refreshResults],
  );

  useEffect(() => {
    const supabase = createClient();

    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return;
      setAccount({ id: user.id, email: user.email ?? null });
      void loadForUser(user.id);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (event === "SIGNED_OUT") {
          handledUserId.current = null;
          setAccount(null);
          setBigFive(null);
          setOtherResults(EMPTY_OTHER_RESULTS);
          setDerived(EMPTY_DERIVED);
          setDerivedAt(null);
          setInputTimes(NO_INPUTS);
          setDeriveError(null);
          setColourPie(null);
        } else if (session?.user && event === "SIGNED_IN") {
          setAccount({
            id: session.user.id,
            email: session.user.email ?? null,
          });
          void loadForUser(session.user.id);
        }
      },
    );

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

  async function readTheRest() {
    if (!account) return;
    setDeriving(true);
    setDeriveError(null);
    try {
      const res = await fetch("/api/derive", { method: "POST" });
      if (res.status === 429) setDeriveError("limit");
      else if (res.status === 503) setDeriveError("steam");
      else if (!res.ok) setDeriveError("failed");
      else await refreshResults(account.id);
    } catch {
      setDeriveError("failed");
    } finally {
      setDeriving(false);
    }
  }

  async function redoColourPie() {
    clearProgress();
    setColourPie(null);
    if (account) {
      await createClient()
        .from("system_results")
        .delete()
        .eq("user_id", account.id)
        .eq("system", "colour_pie");
      await refreshResults(account.id);
    }
    setFlow("open");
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

  const inputsReady = Boolean(
    account && inputTimes.bigFive && inputTimes.colourPie,
  );
  const hasReadings = Boolean(
    derived.house ||
    derived.element ||
    derived.alignment ||
    derived.temperament,
  );
  const hasSpirit = Boolean(derived.animal || derived.dog || derived.creature);
  const latestInput = Math.max(
    Date.parse(inputTimes.bigFive ?? "") || 0,
    Date.parse(inputTimes.colourPie ?? "") || 0,
  );
  const stale = Boolean(
    derivedAt && latestInput > (Date.parse(derivedAt) || 0),
  );
  const showDerive = inputsReady && (!hasReadings || stale || deriving);
  const deriveLabel = deriving
    ? "Reading…"
    : stale
      ? "Read again"
      : "Read the rest";

  const spiritPicks = [
    { label: "Animal", result: derived.animal },
    { label: "Dog", result: derived.dog },
    { label: "Creature", result: derived.creature },
  ];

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
    <button
      key="upload"
      type="button"
      className="btn"
      onClick={() => openUpload("big_five")}
    >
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
              <button
                type="button"
                className="link-btn"
                onClick={handleSignOut}
              >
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
        <Panel
          title="Big Five"
          active
          settled={bigFiveFilled}
          className="lg:col-span-2"
        >
          <div className="flex flex-wrap justify-around gap-x-4 gap-y-6">
            {BIG_FIVE_TRAITS.map(({ key, label }) => (
              <Tube
                key={key}
                label={label}
                value={bigFive ? bigFive[key] : null}
              />
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            {bigFiveFilled
              ? [typeIt, upload, takeTest]
              : [takeTest, upload, typeIt]}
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
              {
                key: "other",
                name: "Other",
                result: otherResults.other?.name ?? null,
              },
            ].map(({ key, name, result }) => (
              <button
                key={key}
                type="button"
                className="test-btn"
                onClick={() => openUpload(key as TestId)}
                aria-label={result ? `${name}: ${result}` : name}
              >
                <span
                  aria-hidden
                  className={`socket ${result ? "socket-lit" : ""}`}
                />
                <span className="test-btn-name">{result ?? name}</span>
              </button>
            ))}
          </div>
        </Panel>

        <Panel title="Colour pie" active settled={Boolean(colourPie)}>
          <div className="flex flex-col items-center gap-3">
            <ColourDial displaySize={170} lit={colourPie?.colours ?? []} />
            {colourPie ? (
              <div className="flex flex-col items-center gap-2 text-center">
                <h3 className="text-[22px] text-bronze">
                  {colourPie.colours
                    .map((c, i) =>
                      i === 0 ? COLOUR_NAMES[c] : COLOUR_NAMES[c].toLowerCase(),
                    )
                    .join(", ")}
                </h3>
                {colourPie.reasons.map((r) => (
                  <p key={r.colour} className="text-ink">
                    {r.line}
                  </p>
                ))}
                <button
                  type="button"
                  className="btn mt-1"
                  onClick={redoColourPie}
                >
                  Redo
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn"
                onClick={() => setFlow("open")}
              >
                Start
              </button>
            )}
          </div>
        </Panel>

        <Panel
          title="Readings"
          active={inputsReady}
          settled={hasReadings}
          className="lg:col-span-2"
        >
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {DERIVED_SYSTEMS.map((system, i) => (
              <Gauge
                key={system.id}
                name={system.name}
                reading={gaugeReading(system.id, derived)}
                delay={i * 200}
                wobble={deriving}
              />
            ))}
          </div>
          {showDerive ? (
            <div className="mt-2 flex flex-col items-center gap-2">
              <button
                type="button"
                className="btn"
                disabled={deriving}
                onClick={readTheRest}
              >
                {deriveLabel}
              </button>
              {deriveError ? (
                <p role="alert">{DERIVE_MESSAGES[deriveError]}</p>
              ) : null}
            </div>
          ) : null}
        </Panel>

        <Panel title="Spirit picks" settled={hasSpirit}>
          <div className="flex flex-wrap justify-around gap-4">
            {spiritPicks.map((pick) => (
              <Porthole
                key={pick.label}
                label={pick.label}
                result={pick.result}
              />
            ))}
          </div>
        </Panel>

        <Panel
          title="Six defining traits"
          settled={Boolean(derived.traits)}
          className="lg:col-span-3"
        >
          <div className="flex flex-wrap items-center gap-6">
            <ul className="flex flex-wrap gap-3">
              {Array.from({ length: 6 }, (_, i) => {
                const trait = derived.traits?.[i];
                return (
                  <li
                    key={i}
                    className={`flex flex-col items-center gap-1 ${derived.traits ? "w-[92px]" : ""}`}
                  >
                    <Bulb lit={Boolean(trait)} delay={i * 150} />
                    {trait ? (
                      <span className="text-ink">{capitalise(trait.name)}</span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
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
      {flow !== "closed" ? (
        <ColourPieFlow
          signedIn={Boolean(account)}
          autoSubmit={flow === "autoSubmit"}
          onNeedSignIn={() => {
            writePending({ system: "colour_pie_submit" });
            setModal("signIn");
          }}
          onDone={() => {
            setFlow("closed");
            if (account) void refreshResults(account.id);
          }}
          onClose={() => setFlow("closed")}
        />
      ) : null}
      {modal === "signIn" ? (
        <SignInModal onClose={() => setModal("none")} />
      ) : null}
    </main>
  );
}
