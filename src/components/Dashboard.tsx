"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { deckReadiness, saveBigFive } from "@/app/actions";
import { AskAiModal } from "@/components/AskAiModal";
import {
  ReadConfirmModal,
  type ReadInput,
} from "@/components/ReadConfirmModal";
import { BigFiveModal } from "@/components/BigFiveModal";
import { readLlmImport } from "@/lib/llm-import";
import { ColourPieFlow } from "@/components/ColourPieFlow";
import { Panel } from "@/components/Panel";
import { SignInModal } from "@/components/SignInModal";
import { CastResults } from "@/components/CastResults";
import { CAST_KEY } from "@/lib/franchises";
import { FILM_FRANCHISES, FRANCHISES, TV_FRANCHISES } from "@/data/franchises";
import { testLabel, type ScoredTest } from "@/lib/test-scores";
import { ResultDrawer, type DrawerTarget } from "@/components/ResultDrawer";
import { MatchResults } from "@/components/MatchResults";
import { UploadModal } from "@/components/UploadModal";
import {
  castSlice,
  readCastResults,
  readMatchResults,
  type CastResults as CastResultsData,
  type MatchResults as MatchResultsData,
} from "@/lib/franchise";
import { OUT_OF_STEAM, spiritImageUrl } from "@/lib/display";
import {
  Bulb,
  ColourDial,
  LeverToggle,
  Porthole,
  Reading,
  Tube,
  type ReadingText,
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
  EMPTY_DERIVED,
  alignmentLabel,
  capitalise,
  readDerived,
  type Derived,
} from "@/lib/profile";
import { colourList } from "@/lib/display";
import type { ArguableSystem, ColourPieValue } from "@/lib/schemas";
import { readColourPie } from "@/lib/colourPie";
import { createClient } from "@/lib/supabase/client";
import { DERIVED_SYSTEMS } from "@/lib/systems";
import type { TestId } from "@/lib/tests";

const DERIVE_MESSAGES = {
  limit: "That's enough readings for today. Try again tomorrow.",
  steam: OUT_OF_STEAM,
  failed: "That didn't work. Try again.",
} as const;

const SPIRIT_KINDS = ["animal", "dog", "creature"] as const;

const DECK_MESSAGES = {
  big_five: "Add your Big Five first.",
  colour_pie: "Do the colour pie first.",
  reading: "Read your personality first.",
  signed_out: "Sign in first.",
  failed: "That didn't open. Try again.",
} as const;

type DeckMessage = keyof typeof DECK_MESSAGES;

function isDeckMessage(x: unknown): x is DeckMessage {
  return typeof x === "string" && x in DECK_MESSAGES;
}

const CAST_MESSAGES = {
  limit: "That's enough casting for today. Try again tomorrow.",
  steam: OUT_OF_STEAM,
  failed: "That didn't work. Try again.",
} as const;

const MATCH_MESSAGES = {
  limit: "That's enough franchises for today. Try again tomorrow.",
  steam: OUT_OF_STEAM,
  failed: "That didn't work. Try another name.",
} as const;

type ResultRow = {
  system: string;
  value: unknown;
  updated_at: string | null;
  reasoning: string | null;
  source: string | null;
};

type InputTimes = { bigFive: string | null; colourPie: string | null };
const NO_INPUTS: InputTimes = { bigFive: null, colourPie: null };

function readingText(id: string, d: Derived): ReadingText | null {
  switch (id) {
    case "house":
      return d.house
        ? { result: d.house.primary, secondary: d.house.secondary }
        : null;
    case "element":
      return d.element
        ? {
            result: capitalise(d.element.primary),
            secondary: capitalise(d.element.secondary),
          }
        : null;
    case "alignment":
      return d.alignment ? { result: alignmentLabel(d.alignment) } : null;
    case "temperament":
      return d.temperament
        ? {
            result: capitalise(d.temperament.primary),
            secondary: capitalise(d.temperament.secondary),
          }
        : null;
    default:
      return null;
  }
}

function readingValue(id: string, d: Derived): unknown {
  return id === "house" ||
    id === "element" ||
    id === "alignment" ||
    id === "temperament"
    ? d[id]
    : null;
}

type Account = { id: string; email: string | null } | null;
type OpenModal =
  "none" | "bigFive" | "signIn" | "upload" | "askAi" | "confirmRead";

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
  const [colourPie, setColourPie] = useState<ColourPieValue | null>(null);
  const [flow, setFlow] = useState<"closed" | "open" | "autoSubmit">("closed");
  const [resultRows, setResultRows] = useState<Record<string, ResultRow>>({});
  // TODO: remove once spirit images are confirmed working. Shows the route's
  // error under each porthole.
  const [imageErrors, setImageErrors] = useState<Record<string, string>>({});
  const [drawer, setDrawer] = useState<{
    target: DrawerTarget;
    autoMessage: string | null;
  } | null>(null);
  const router = useRouter();
  const [deckMessage, setDeckMessage] = useState<DeckMessage | null>(null);
  const [matches, setMatches] = useState<MatchResultsData[]>([]);
  const [matchInput, setMatchInput] = useState("");
  const [matching, setMatching] = useState(false);
  const [matchError, setMatchError] = useState<
    keyof typeof MATCH_MESSAGES | null
  >(null);
  const [openMatch, setOpenMatch] = useState<MatchResultsData | null>(null);
  const [cast, setCast] = useState<CastResultsData | null>(null);
  const [casting, setCasting] = useState(false);
  const [castError, setCastError] = useState<keyof typeof CAST_MESSAGES | null>(
    null,
  );
  const [openCast, setOpenCast] = useState(false);
  const handledUserId = useRef<string | null>(null);
  /** Spirit images already asked for on this page load, by kind and name. */
  const askedImages = useRef(new Set<string>());
  /** Set when the header's "Sign in" opened the sign-in modal. */
  const [signInReturning, setSignInReturning] = useState(false);
  /** Set when "Edit" in a test drawer opened the upload modal. */
  const [uploadEditing, setUploadEditing] = useState(false);
  /** Set when "Add" in the reading confirmation opens another modal. */
  const addedFromConfirm = useRef({ active: false, saved: false });

  const refreshResults = useCallback(async (userId: string) => {
    const supabase = createClient();
    const [{ data, error }, { data: traitsRow }, { data: matchRows }] =
      await Promise.all([
        supabase
          .from("system_results")
          .select("system, value, updated_at, reasoning, source")
          .eq("user_id", userId),
        supabase
          .from("traits")
          .select("traits, derived_at")
          .eq("user_id", userId)
          .maybeSingle(),
        supabase
          .from("matches")
          .select("franchise, results, created_at")
          .eq("user_id", userId)
          .order("created_at", { ascending: true }),
      ]);
    if (error || !data) return;

    setMatches(
      (matchRows ?? [])
        .filter((m) => m.franchise !== CAST_KEY)
        .map((m) => readMatchResults(m.results))
        .filter((m): m is MatchResultsData => !!m),
    );
    setCast(
      readCastResults(
        matchRows?.find((m) => m.franchise === CAST_KEY)?.results,
      ),
    );

    setOtherResults(collectOtherResults(data));
    const bigFiveRow = data.find((r) => r.system === "big_five");
    const colourPieRow = data.find((r) => r.system === "colour_pie");
    const value = bigFiveRow ? readBigFive(bigFiveRow.value) : null;
    if (value) setBigFive(value);

    setColourPie(colourPieRow ? readColourPie(colourPieRow.value) : null);
    setResultRows(
      Object.fromEntries(data.map((r) => [r.system, r as ResultRow])),
    );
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
      } else if (pending?.system === "open_ask_ai") {
        clearPending();
        setModal("askAi");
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
          setResultRows({});
          setMatches([]);
          setCast(null);
          setOpenCast(false);
          setOpenMatch(null);
          setDrawer(null);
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

  /**
   * After a code sign-in: close the sign-in modal (unless picking up pending
   * input has already opened another), then load their data and carry on.
   * The SIGNED_IN event may have done this already; loadForUser runs once.
   */
  async function handleSignedIn() {
    setModal((m) => (m === "signIn" ? "none" : m));
    const {
      data: { user },
    } = await createClient().auth.getUser();
    if (!user) return;
    setAccount({ id: user.id, email: user.email ?? null });
    await loadForUser(user.id);
  }

  /** From the header: a returning visitor, so drop any half-finished save. */
  function openSignIn() {
    clearPending();
    setSignInReturning(true);
    setModal("signIn");
  }

  async function handleSaveBigFive(value: BigFiveValue) {
    setSaveFailed(false);

    if (!account) {
      writePending({ system: "big_five", value });
      setBigFive(value);
      setSignInReturning(false);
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
        setSignInReturning(false);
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

  /**
   * Closes the upload or Ask your AI modal. If it was opened from the reading
   * confirmation and something was saved, go back to the confirmation.
   */
  function closeAddedModal() {
    const { active, saved } = addedFromConfirm.current;
    addedFromConfirm.current = { active: false, saved: false };
    setModal(active && saved ? "confirmRead" : "none");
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

  function openSystem(
    system: ArguableSystem,
    autoMessage: string | null = null,
  ) {
    const row = resultRows[system];
    if (!row || !account) return;
    setDrawer({
      target: {
        kind: "system",
        system,
        value: row.value,
        reasoning: row.reasoning,
      },
      autoMessage,
    });
  }

  // Spirit images: ask once per page load for any pick without one. The
  // route saves the URL on the row, so later loads need no call.
  useEffect(() => {
    if (!account) return;
    for (const kind of SPIRIT_KINDS) {
      const row = resultRows[kind];
      const v = row?.value as Record<string, unknown> | undefined;
      const name = v ? String((kind === "dog" ? v.breed : v.name) ?? "") : "";
      if (!name || v?.image_url) continue;
      const key = `${kind}:${name}`;
      if (askedImages.current.has(key)) continue;
      askedImages.current.add(key);
      void fetch("/api/spirit-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind }),
      })
        .then((res) =>
          res.json().catch(() => ({ error: `HTTP ${res.status}` })),
        )
        .then((data: { url?: string | null; error?: string } | null) => {
          const url = data?.url;
          if (!url) {
            // TODO: remove with imageErrors.
            setImageErrors((e) => ({
              ...e,
              [kind]: data?.error ?? "No image returned",
            }));
            return;
          }
          setResultRows((rows) => {
            const current = rows[kind];
            if (!current) return rows;
            return {
              ...rows,
              [kind]: {
                ...current,
                value: { ...(current.value as object), image_url: url },
              },
            };
          });
        })
        .catch((err: unknown) =>
          // TODO: remove with imageErrors.
          setImageErrors((e) => ({ ...e, [kind]: String(err) })),
        );
    }
  }, [account, resultRows]);

  /** A franchise's results, if there are any: from the cast, or a saved match. */
  function franchiseResults(name: string): MatchResultsData | null {
    return (
      (cast ? castSlice(cast, name) : null) ??
      matches.find((m) => m.canonical_name === name) ??
      null
    );
  }

  /** A chip: opens saved results for free, or matches once. */
  function openFranchise(name: string) {
    const saved = franchiseResults(name);
    if (saved) setOpenMatch(saved);
    else void runMatch(name);
  }

  /** The lever: checks the profile on the server first, so it never fails silently. */
  async function openDeck(): Promise<boolean> {
    setDeckMessage(null);
    try {
      const ready = await deckReadiness();
      if (!ready.ok) {
        setDeckMessage(ready.missing);
        return false;
      }
      router.push("/deck");
      return true;
    } catch {
      setDeckMessage("failed");
      return false;
    }
  }

  // If /deck sent us back, say what's missing, then tidy the address.
  useEffect(() => {
    const reason = new URLSearchParams(window.location.search).get("deck");
    if (!reason) return;
    window.history.replaceState(null, "", window.location.pathname);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (isDeckMessage(reason)) setDeckMessage(reason);
  }, []);

  async function castMe() {
    if (!account || casting) return;
    setCasting(true);
    setCastError(null);
    try {
      const res = await fetch("/api/cast", { method: "POST" });
      if (res.status === 429) setCastError("limit");
      else if (res.status === 503) setCastError("steam");
      else if (!res.ok) setCastError("failed");
      else {
        const results = readCastResults(await res.json());
        if (!results) setCastError("failed");
        else {
          setCast(results);
          setOpenCast(true);
        }
      }
    } catch {
      setCastError("failed");
    } finally {
      setCasting(false);
    }
  }

  function matchFranchise(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void runMatch(matchInput);
  }

  async function runMatch(input: string) {
    const franchise = input.trim();
    if (!franchise || !account || matching) return;
    setMatching(true);
    setMatchError(null);
    try {
      const res = await fetch("/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ franchise }),
      });
      if (res.status === 429) setMatchError("limit");
      else if (res.status === 503) setMatchError("steam");
      else if (!res.ok) setMatchError("failed");
      else {
        const results = readMatchResults(await res.json());
        if (!results) setMatchError("failed");
        else {
          setMatchInput("");
          setOpenMatch(results);
          await refreshResults(account.id);
        }
      }
    } catch {
      setMatchError("failed");
    } finally {
      setMatching(false);
    }
  }

  function openUpload(test: TestId) {
    setUploadTest(test);
    setUploadEditing(false);
    if (!account) {
      writePending({ system: "open_upload", test });
      setSignInReturning(false);
      setModal("signIn");
      return;
    }
    setModal("upload");
  }

  function openAskAi() {
    if (!account) {
      writePending({ system: "open_ask_ai" });
      setSignInReturning(false);
      setModal("signIn");
      return;
    }
    setModal("askAi");
  }

  function openTestDrawer(test: ScoredTest) {
    setDrawer({
      target: { kind: "test", test, value: null },
      autoMessage: null,
    });
  }

  function openBigFiveDrawer() {
    setDrawer({
      target: { kind: "big_five", value: bigFive },
      autoMessage: null,
    });
  }

  function openBigFive() {
    setDraft(bigFive);
    setSaveFailed(false);
    setModal("bigFive");
  }

  const bigFiveFilled = bigFive !== null;
  // Matches outside the chip lists, shown as buttons under the input.
  const otherMatches = matches.filter(
    (m) => !FRANCHISES.some((f) => f.name === m.canonical_name),
  );
  // Complete once Big Five, colour pie and traits are saved, whatever
  // profiles.completed_at says.
  const profileComplete = Boolean(
    account && bigFive && colourPie && derived.traits?.length,
  );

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
      ? "Read me again"
      : "Read my personality";

  const spiritPicks = [
    { label: "Animal", system: "animal" as const, result: derived.animal },
    { label: "Dog", system: "dog" as const, result: derived.dog },
    {
      label: "Creature",
      system: "creature" as const,
      result: derived.creature,
    },
  ].map((pick) => ({
    ...pick,
    image: spiritImageUrl(resultRows[pick.system]?.value),
  }));

  const takeTest = (
    <a
      key="take"
      className="btn max-md:order-first max-md:col-span-2"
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
      className="btn max-md:order-1"
      onClick={() => openUpload("big_five")}
    >
      Upload a result
    </button>
  );
  const typeIt = (
    <button
      key="type"
      type="button"
      className={`btn max-md:order-2 ${bigFiveFilled ? "" : "btn-primary"}`}
      onClick={openBigFive}
    >
      {bigFiveFilled ? "Edit" : "Type it in"}
    </button>
  );

  const colourPieRow = resultRows.colour_pie;
  const llmImport = readLlmImport(resultRows.llm_import?.value);
  const bigFiveRow = resultRows.big_five;
  const showRecheck = Boolean(
    colourPie &&
    colourPieRow?.source !== "verified" &&
    bigFiveRow?.updated_at &&
    colourPieRow?.updated_at &&
    Date.parse(bigFiveRow.updated_at) > Date.parse(colourPieRow.updated_at),
  );

  const drawerTest = drawer?.target.kind === "test" ? drawer.target.test : null;

  // Keep an open drawer showing the latest saved result.
  const drawerTarget: DrawerTarget | null =
    drawer?.target.kind === "system" && resultRows[drawer.target.system]
      ? {
          ...drawer.target,
          value: resultRows[drawer.target.system].value,
          reasoning: resultRows[drawer.target.system].reasoning,
        }
      : drawer?.target.kind === "big_five"
        ? {
            kind: "big_five",
            value: bigFive,
            // Choosing one closes the drawer, then carries on as from the panel.
            actions: (
              <div
                className="flex flex-wrap gap-3"
                onClick={() => setDrawer(null)}
              >
                {[takeTest, upload, typeIt]}
              </div>
            ),
          }
        : drawer?.target.kind === "test" && drawerTest
          ? {
              ...drawer.target,
              value: otherResults.values[drawer.target.test] ?? null,
              actions: (
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setUploadTest(drawerTest);
                      setUploadEditing(true);
                      setModal("upload");
                    }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => openUpload(drawerTest)}
                  >
                    Upload a result
                  </button>
                </div>
              ),
            }
          : (drawer?.target ?? null);

  // What the reading will use, for the confirmation step.
  const addFromConfirm = (open: () => void) => () => {
    addedFromConfirm.current = { active: true, saved: false };
    open();
  };
  const readInputs: ReadInput[] = [
    {
      key: "big_five",
      name: "Big Five",
      saved: bigFive
        ? BIG_FIVE_TRAITS.map(({ key }) => Math.round(bigFive[key])).join(" · ")
        : null,
    },
    {
      key: "colour_pie",
      name: "Colour pie",
      saved: colourPie ? colourList(colourPie.colours) : null,
    },
    ...OTHER_TESTS.map(({ system, name }) => ({
      key: system,
      name,
      saved: otherResults.known[system] ?? null,
      onAdd: addFromConfirm(() => openUpload(system)),
    })),
    {
      key: "other",
      name: "Other",
      saved: otherResults.other?.name ?? null,
      onAdd: addFromConfirm(() => openUpload("other")),
    },
    {
      key: "llm_import",
      name: "Ask your AI",
      saved: llmImport ? "Saved" : null,
      onAdd: addFromConfirm(() => setModal("askAi")),
    },
  ];

  return (
    <main className="mx-auto flex w-full max-w-[1344px] flex-col gap-3 p-3 md:gap-4 md:p-6">
      <header className="flex min-h-12 flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-[28px] font-bold leading-none text-bronze md:text-[32px]">
          archetype
        </h1>
        <div className="flex flex-wrap items-center gap-4">
          {account ? (
            <div className="flex items-center gap-3">
              <span className="text-ink max-md:hidden">{account.email}</span>
              <button
                type="button"
                className="link-btn"
                onClick={handleSignOut}
              >
                Sign out
              </button>
            </div>
          ) : (
            <button type="button" className="text-btn" onClick={openSignIn}>
              Sign in
            </button>
          )}
          <div className="flex items-center gap-3">
            <span id="deck-label" className="text-ink max-md:sr-only">
              Your deck
            </span>
            <LeverToggle
              labelId="deck-label"
              active={Boolean(account && profileComplete)}
              onPull={openDeck}
            />
          </div>
        </div>
        {deckMessage ? (
          <p role="alert" className="w-full text-right">
            {DECK_MESSAGES[deckMessage]}
          </p>
        ) : null}
      </header>

      <div className="grid grid-cols-1 gap-3 md:gap-4 lg:grid-cols-3">
        <Panel
          title={
            <button
              type="button"
              className="heading-btn"
              onClick={openBigFiveDrawer}
            >
              Big Five
            </button>
          }
          active
          settled={bigFiveFilled}
          className="lg:col-span-2"
          alignTop
        >
          <div className="flex flex-wrap justify-around gap-x-4 gap-y-6 max-md:flex-col max-md:gap-[14px]">
            {BIG_FIVE_TRAITS.map(({ key, label }) => (
              <div key={key} className="relative max-md:w-full">
                <Tube label={label} value={bigFive ? bigFive[key] : null} />
                <button
                  type="button"
                  className="hit-area"
                  aria-label={`Big Five: ${label}`}
                  onClick={openBigFiveDrawer}
                />
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3 max-md:grid max-md:grid-cols-2 max-md:gap-[10px] max-md:[&>*]:min-h-11">
            {bigFiveFilled
              ? [typeIt, upload, takeTest]
              : [takeTest, upload, typeIt]}
          </div>

          <div
            role="group"
            aria-labelledby="other-tests-label"
            className="mt-[14px] flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-bronze-deep pt-[14px] max-md:grid max-md:grid-cols-2 max-md:gap-x-3 max-md:gap-y-1"
          >
            <span id="other-tests-label" className="text-ink max-md:col-span-2">
              Other tests
            </span>
            {[
              ...OTHER_TESTS.map(({ system, name }) => {
                const short = otherResults.known[system] ?? null;
                return {
                  key: system,
                  saved: Boolean(short),
                  label: testLabel(name, short, system === "anatomy_of_love"),
                  onClick: () =>
                    short ? openTestDrawer(system) : openUpload(system),
                };
              }),
              {
                key: "other",
                saved: Boolean(otherResults.other),
                label: otherResults.other
                  ? testLabel(
                      otherResults.other.name,
                      otherResults.other.result,
                      true,
                    )
                  : "Other",
                onClick: () => openUpload("other"),
              },
            ].map(({ key, saved, label, onClick }) => (
              <button
                key={key}
                type="button"
                className="test-btn max-md:h-10 max-md:min-w-0 max-md:justify-start"
                onClick={onClick}
              >
                <span
                  aria-hidden
                  className={`socket ${saved ? "socket-lit" : ""}`}
                />
                <span className="test-btn-name">{label}</span>
              </button>
            ))}
            <button
              type="button"
              className="test-btn max-md:h-10 max-md:min-w-0 max-md:justify-start"
              onClick={openAskAi}
            >
              <span
                aria-hidden
                className={`socket ${llmImport ? "socket-lit" : ""}`}
              />
              <span className="test-btn-name">Ask your AI</span>
            </button>
          </div>
        </Panel>

        <Panel
          title="Colour pie"
          active
          settled={Boolean(colourPie)}
          className="max-md:order-first"
        >
          <div className="flex flex-col items-center gap-3 text-center max-md:[&_svg]:h-[150px] max-md:[&_svg]:w-[150px]">
            {colourPie ? (
              <div className="flex flex-col items-center gap-3 text-center">
                <div className="hover-lift relative flex flex-col items-center gap-2">
                  <ColourDial
                    className="dial-lift lift-target"
                    displaySize={170}
                    lit={colourPie.colours}
                    strengths={colourPie.strengths}
                  />
                  <h3 className="text-[22px] text-bronze">
                    {colourList(colourPie.colours)}
                  </h3>
                  {colourPie.summary ? (
                    <p className="line-clamp-2 max-w-[36ch] text-ink">
                      {colourPie.summary}
                    </p>
                  ) : null}
                  <button
                    type="button"
                    className="hit-area"
                    aria-label={`Colour pie: ${colourList(colourPie.colours)}`}
                    onClick={() => openSystem("colour_pie")}
                  />
                </div>
                <div className="flex flex-wrap justify-center gap-3">
                  {showRecheck ? (
                    <button
                      type="button"
                      className="btn"
                      onClick={() =>
                        openSystem(
                          "colour_pie",
                          "My Big Five is in now. Do my colours still fit?",
                        )
                      }
                    >
                      Check against my Big Five
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="btn"
                    onClick={() => openSystem("colour_pie")}
                  >
                    More
                  </button>
                </div>
              </div>
            ) : (
              <>
                <ColourDial displaySize={170} lit={[]} />
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setFlow("open")}
                >
                  Start
                </button>
              </>
            )}
          </div>
        </Panel>

        <Panel
          title="Readings"
          active={inputsReady}
          settled={hasReadings}
          className="lg:col-span-2"
        >
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {DERIVED_SYSTEMS.map((system, i) => {
              const text = readingText(system.id, derived);
              return (
                <div key={system.id} className="hover-lift relative">
                  <Reading
                    name={system.name}
                    system={system.id}
                    value={readingValue(system.id, derived)}
                    text={text}
                    delay={i * 200}
                  />
                  {text ? (
                    <button
                      type="button"
                      className="hit-area"
                      aria-label={`${system.name}: ${text.result}`}
                      onClick={() => openSystem(system.id as ArguableSystem)}
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
          {showDerive ? (
            <div className="mt-2 flex flex-col items-center gap-2">
              <button
                type="button"
                className="btn btn-primary"
                disabled={deriving}
                onClick={() => setModal("confirmRead")}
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
          <div className="grid grid-cols-3 items-start gap-2 md:gap-3">
            {spiritPicks.map((pick) => (
              <div key={pick.label} className="hover-lift relative min-w-0">
                <Porthole
                  label={pick.label}
                  result={pick.result}
                  image={pick.image}
                />
                {/* TODO: remove with imageErrors. */}
                {pick.result && !pick.image && imageErrors[pick.system] ? (
                  <p className="mt-1 text-center text-[11px] leading-tight break-words text-ink/70">
                    {imageErrors[pick.system]}
                  </p>
                ) : null}
                {pick.result ? (
                  <button
                    type="button"
                    className="hit-area"
                    aria-label={`${pick.label}: ${pick.result}`}
                    onClick={() => openSystem(pick.system)}
                  />
                ) : null}
              </div>
            ))}
          </div>
        </Panel>

        <Panel
          title="Six defining traits"
          settled={Boolean(derived.traits)}
          className="lg:col-span-3"
        >
          <ul className="grid grid-cols-6 gap-2 md:gap-4">
            {Array.from({ length: 6 }, (_, i) => {
              const trait = derived.traits?.[i];
              return (
                <li
                  key={i}
                  className="hover-lift relative flex min-w-0 flex-col items-center gap-1 text-center"
                >
                  <Bulb lit={Boolean(trait)} delay={i * 150} />
                  {trait ? (
                    <>
                      <span className="break-words text-ink max-md:text-[14px]">
                        {capitalise(trait.name)}
                      </span>
                      <button
                        type="button"
                        className="hit-area"
                        aria-label={capitalise(trait.name)}
                        onClick={() =>
                          setDrawer({
                            target: { kind: "trait", trait },
                            autoMessage: null,
                          })
                        }
                      />
                    </>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel
          settled={Boolean(cast)}
          active={Boolean(profileComplete)}
          className="lg:col-span-3"
          alignTop
        >
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-x-5 gap-y-3 max-md:flex-col max-md:items-stretch">
              <h2 className="text-[20px] text-ink md:mr-auto md:text-[22px]">
                Characters
              </h2>
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 max-md:order-last">
                {casting ? (
                  <p role="status">Casting across 18 worlds…</p>
                ) : cast ? (
                  <>
                    <p className="flex flex-wrap items-baseline gap-x-1">
                      {cast.rows.slice(0, 3).map((row, i, top) => (
                        <span key={`${row.franchise}-${row.name}`}>
                          <button
                            type="button"
                            className="cast-name"
                            onClick={() => setOpenCast(true)}
                          >
                            {row.name}
                          </button>
                          {i < top.length - 1 ? (
                            <span className="font-display text-[18px] text-bronze">
                              ,
                            </span>
                          ) : null}
                        </span>
                      ))}
                    </p>
                    <button
                      type="button"
                      className="text-btn"
                      onClick={() => setOpenCast(true)}
                    >
                      See all
                    </button>
                  </>
                ) : null}
              </div>
              <button
                type="button"
                className="btn btn-primary max-md:min-h-11 max-md:w-full"
                disabled={!profileComplete || casting}
                onClick={() => void castMe()}
              >
                {casting ? "Casting…" : cast ? "Recast" : "Cast me"}
              </button>
            </div>
            {castError ? <p role="alert">{CAST_MESSAGES[castError]}</p> : null}
            {(
              [
                ["Films", FILM_FRANCHISES],
                ["TV", TV_FRANCHISES],
              ] as const
            ).map(([label, list]) => (
              <div
                key={label}
                role="group"
                aria-labelledby={`chips-${label}`}
                className="flex items-center gap-3"
              >
                <span id={`chips-${label}`} className="w-12 shrink-0 text-ink">
                  {label}
                </span>
                <div className="chip-row min-w-0 flex-1">
                  {list.map((f) => (
                    <button
                      key={f.slug}
                      type="button"
                      className="chip"
                      data-saved={franchiseResults(f.name) ? "true" : undefined}
                      disabled={!profileComplete || matching}
                      onClick={() => openFranchise(f.name)}
                    >
                      {f.name}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <form onSubmit={matchFranchise} className="flex items-center gap-3">
              <label htmlFor="characters-input" className="sr-only">
                Any other series, book or film
              </label>
              <input
                id="characters-input"
                className="field min-w-0 flex-1"
                placeholder="Any other series, book or film"
                maxLength={100}
                value={matchInput}
                disabled={!profileComplete || matching}
                onChange={(e) => setMatchInput(e.target.value)}
              />
              <button
                type="submit"
                className="btn btn-primary max-md:min-h-11"
                disabled={!profileComplete || matching || !matchInput.trim()}
              >
                Match
              </button>
            </form>
            {matching ? <p role="status">Casting…</p> : null}
            {matchError ? (
              <p role="alert">{MATCH_MESSAGES[matchError]}</p>
            ) : null}
            {otherMatches.length ? (
              <div className="flex flex-wrap gap-2">
                {otherMatches.map((m) => (
                  <button
                    key={m.canonical_name}
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setOpenMatch(m)}
                  >
                    {m.canonical_name}
                  </button>
                ))}
              </div>
            ) : null}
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
      <footer className="pt-2 text-center text-ink">
        <p>Archetype is for fun. It isn&apos;t a psychological assessment.</p>
      </footer>
      {openCast && cast ? (
        <CastResults results={cast} onClose={() => setOpenCast(false)} />
      ) : null}
      {openMatch ? (
        <MatchResults results={openMatch} onClose={() => setOpenMatch(null)} />
      ) : null}
      {drawerTarget && (account || drawerTarget.kind === "big_five") ? (
        <ResultDrawer
          key={
            drawerTarget.kind === "trait"
              ? `trait-${drawerTarget.trait.name}`
              : drawerTarget.kind === "big_five"
                ? "big_five"
                : drawerTarget.kind === "test"
                  ? `test-${drawerTarget.test}`
                  : drawerTarget.system
          }
          target={drawerTarget}
          userId={account?.id ?? null}
          autoMessage={drawer?.autoMessage ?? null}
          onResultChanged={() => {
            if (account) void refreshResults(account.id);
          }}
          onClose={() => setDrawer(null)}
        />
      ) : null}
      {modal === "askAi" && account ? (
        <AskAiModal
          saved={llmImport}
          onSaved={() => {
            addedFromConfirm.current.saved = true;
            void refreshResults(account.id);
          }}
          onClose={closeAddedModal}
        />
      ) : null}
      {modal === "upload" && account ? (
        <UploadModal
          test={uploadTest}
          userId={account.id}
          editing={
            uploadEditing && uploadTest !== "big_five" && uploadTest !== "other"
              ? otherResults.values[uploadTest]
              : undefined
          }
          onSaved={() => {
            addedFromConfirm.current.saved = true;
            void refreshResults(account.id);
          }}
          onClose={closeAddedModal}
        />
      ) : null}
      {modal === "confirmRead" ? (
        <ReadConfirmModal
          inputs={readInputs}
          onRead={() => {
            setModal("none");
            void readTheRest();
          }}
          onClose={() => setModal("none")}
        />
      ) : null}
      {flow !== "closed" ? (
        <ColourPieFlow
          signedIn={Boolean(account)}
          autoSubmit={flow === "autoSubmit"}
          onNeedSignIn={() => {
            writePending({ system: "colour_pie_submit" });
            setSignInReturning(false);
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
        <SignInModal
          title={signInReturning ? "Welcome back" : "Save your profile"}
          onClose={() => setModal("none")}
          onSignedIn={() => void handleSignedIn()}
        />
      ) : null}
    </main>
  );
}
