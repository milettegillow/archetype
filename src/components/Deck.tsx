"use client";

import { isTileSystem, ResultTile } from "@/components/ResultTile";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ColourDial, PortholeWindow, Tube } from "@/components/instruments";
import { COLOUR_HEX, COLOUR_NAMES } from "@/lib/colour-pie-bank";
import type { DeckData, DeckResult } from "@/lib/deck";
import { OUT_OF_STEAM, spiritImageUrl } from "@/lib/display";

const NEXT_KEYS = new Set(["ArrowDown", "ArrowRight", "PageDown"]);
const PREV_KEYS = new Set(["ArrowUp", "ArrowLeft", "PageUp"]);

function Slide({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="deck-slide">
      <div className="deck-frame panel">
        <span aria-hidden className="rivet left-3" />
        <span aria-hidden className="rivet right-3" />
        {children}
      </div>
    </section>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return <h2 className="deck-heading">{children}</h2>;
}

function ResultSlide({ r }: { r: DeckResult }) {
  return (
    <Slide label={r.title}>
      <Heading>{r.title}</Heading>
      {isTileSystem(r.system) ? (
        <ResultTile system={r.system} value={r.value} className="deck-tile" />
      ) : null}
      <p className="deck-result">{r.result}</p>
      {r.secondary ? <p className="deck-sub">{r.secondary}</p> : null}
      {r.line ? <p className="deck-line">{r.line}</p> : null}
    </Slide>
  );
}

type ShortState =
  | { kind: "ready"; text: string }
  | { kind: "writing" }
  | { kind: "error"; message: string };

function useShortVersion(deck: DeckData): ShortState {
  const [state, setState] = useState<ShortState>(
    deck.shortVersion && !deck.shortVersionStale
      ? { kind: "ready", text: deck.shortVersion }
      : { kind: "writing" },
  );

  useEffect(() => {
    if (deck.shortVersion && !deck.shortVersionStale) return;
    let cancelled = false;
    (async () => {
      let next: ShortState;
      try {
        const res = await fetch("/api/short-version", { method: "POST" });
        const body = (await res.json().catch(() => ({}))) as { text?: string };
        if (res.ok && body.text) next = { kind: "ready", text: body.text };
        else if (deck.shortVersion)
          next = { kind: "ready", text: deck.shortVersion };
        else if (res.status === 503)
          next = { kind: "error", message: OUT_OF_STEAM };
        else
          next = {
            kind: "error",
            message: "The short version didn't come through. Try again later.",
          };
      } catch {
        next = deck.shortVersion
          ? { kind: "ready", text: deck.shortVersion }
          : {
              kind: "error",
              message:
                "The short version didn't come through. Try again later.",
            };
      }
      if (!cancelled) setState(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [deck.shortVersion, deck.shortVersionStale]);

  return state;
}

export function Deck({ deck }: { deck: DeckData }) {
  const scroller = useRef<HTMLElement>(null);
  const short = useShortVersion(deck);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = scroller.current;
      if (!el || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("a, button, input, textarea")) {
        if (e.key === " " || e.key === "Enter") return;
      }
      const isSpace = e.key === " ";
      const forward = NEXT_KEYS.has(e.key) || (isSpace && !e.shiftKey);
      const back = PREV_KEYS.has(e.key) || (isSpace && e.shiftKey);
      if (!forward && !back) return;
      e.preventDefault();
      const slides = Array.from(
        el.querySelectorAll<HTMLElement>(".deck-slide"),
      );
      const current = Math.round(el.scrollTop / el.clientHeight);
      const next = Math.min(
        Math.max(current + (forward ? 1 : -1), 0),
        slides.length - 1,
      );
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      slides[next]?.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <nav className="deck-buttons" aria-label="Deck">
        <Link href="/" className="btn">
          Back to dashboard
        </Link>
        <button type="button" className="btn" onClick={() => window.print()}>
          Download PDF
        </button>
      </nav>

      <main ref={scroller} className="deck">
        <Slide label="Title">
          <h1 className="deck-heading">{deck.name}</h1>
          {deck.headline ? (
            <p className="deck-result deck-headline">{deck.headline}</p>
          ) : null}
        </Slide>

        {deck.bigFive ? (
          <Slide label="Big Five">
            <Heading>Big Five</Heading>
            <div className="deck-instruments flex flex-wrap items-end justify-center gap-6">
              {deck.bigFive.map((t) => (
                <Tube key={t.label} label={t.label} value={t.value} />
              ))}
            </div>
          </Slide>
        ) : null}

        {deck.otherTests.length ? (
          <Slide label="Other tests">
            <Heading>Other tests</Heading>
            <dl className="deck-list">
              {deck.otherTests.map((t) => (
                <div key={t.name}>
                  <dt>{t.name}</dt>
                  <dd className="deck-value">{t.result}</dd>
                </div>
              ))}
            </dl>
          </Slide>
        ) : null}

        {deck.colourPie ? (
          <Slide label="Colour pie">
            <Heading>Colour pie</Heading>
            <div className="deck-split">
              <ColourDial
                displaySize={280}
                lit={deck.colourPie.colours}
                strengths={deck.colourPie.strengths}
              />
              <div className="flex flex-col gap-4">
                <p className="deck-result">{deck.colourPie.label}</p>
                {deck.colourPie.reasons.map((r) => (
                  <p key={r.colour} className="deck-line">
                    <span className="text-bronze">
                      {COLOUR_NAMES[r.colour]}.
                    </span>{" "}
                    {r.line}
                  </p>
                ))}
              </div>
            </div>
          </Slide>
        ) : null}

        {deck.singles.map((r) => (
          <ResultSlide key={r.title} r={r} />
        ))}

        {deck.traits.length ? (
          <Slide label="Six defining traits">
            <Heading>Six defining traits</Heading>
            <dl className="deck-grid">
              {deck.traits.map((t) => (
                <div key={t.name}>
                  <dt className="deck-value">{t.name}</dt>
                  <dd className="text-ink">{t.definition}</dd>
                </div>
              ))}
            </dl>
          </Slide>
        ) : null}

        {deck.spirits.length ? (
          <Slide label="Spirit picks">
            <Heading>Spirit picks</Heading>
            <dl className="deck-grid deck-grid-3">
              {deck.spirits.map((s) => (
                <div key={s.title}>
                  <dt className="flex flex-col gap-3">
                    <PortholeWindow
                      lit
                      image={spiritImageUrl(s.value)}
                      className="h-28 w-28"
                    />
                    {s.title}
                  </dt>
                  <dd className="deck-value">{s.result}</dd>
                  {s.line ? <dd className="text-ink">{s.line}</dd> : null}
                </div>
              ))}
            </dl>
          </Slide>
        ) : null}

        {deck.characters.length ? (
          <Slide label="Characters">
            <Heading>Characters</Heading>
            <dl className="deck-grid deck-grid-3">
              {deck.characters.map((c) => (
                <div key={`${c.franchise}-${c.name}`}>
                  <dt>{c.franchise}</dt>
                  <dd className="deck-value">{c.name}</dd>
                  <dd className="flex items-center gap-2 text-ink">
                    {c.colours.map((colour) => (
                      <span
                        key={colour}
                        role="img"
                        aria-label={COLOUR_NAMES[colour]}
                        className="inline-block h-4 w-4 rounded-full border border-bronze-edge"
                        style={{ background: COLOUR_HEX[colour] }}
                      />
                    ))}
                    <span>{c.total} out of 9</span>
                  </dd>
                </div>
              ))}
            </dl>
          </Slide>
        ) : null}

        <Slide label="The short version">
          <Heading>The short version</Heading>
          {short.kind === "ready" ? (
            <p className="deck-short">{short.text}</p>
          ) : short.kind === "writing" ? (
            <p role="status" className="deck-line">
              Writing…
            </p>
          ) : (
            <p role="alert" className="deck-line">
              {short.message}
            </p>
          )}
        </Slide>
      </main>
    </>
  );
}
