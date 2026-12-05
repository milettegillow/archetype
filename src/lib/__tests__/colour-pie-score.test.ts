import assert from "node:assert/strict";
import { test } from "node:test";
import { SLIDERS, STATEMENTS } from "../colour-pie-bank";
import {
  chooseColours,
  clampAdjusted,
  glowOpacity,
  MAX_RAW,
  rawPoints,
  rawStrengths,
  type Strengths,
} from "../colour-pie-score";

test("bank has 20 sliders, 10 statements, each colour in 8 sliders", () => {
  assert.equal(SLIDERS.length, 20);
  assert.equal(STATEMENTS.length, 10);
  for (const c of ["white", "blue", "black", "red", "green"] as const) {
    assert.equal(
      SLIDERS.filter((s) => s.a.colour === c || s.b.colour === c).length,
      8,
    );
    assert.equal(STATEMENTS.filter((s) => s.colour === c).length, 2);
  }
  assert.equal(MAX_RAW, 24);
});

test("slider points: strongly 2, leaning 1, equal 0.5 each", () => {
  const p = rawPoints(
    [
      { a: "white", b: "blue", value: -2 },
      { a: "white", b: "blue", value: 1 },
      { a: "red", b: "green", value: 0 },
    ],
    [],
  );
  assert.deepEqual(p, { white: 2, blue: 1, black: 0, red: 0.5, green: 0.5 });
});

test("statements map -2..2 to 0..4", () => {
  const p = rawPoints(
    [],
    [
      { colour: "black", value: -2 },
      { colour: "red", value: 2 },
      { colour: "green", value: 0 },
    ],
  );
  assert.deepEqual(p, { white: 0, blue: 0, black: 0, red: 4, green: 2 });
});

test("all-in on one colour normalises to 100", () => {
  const sliders = SLIDERS.map((s) => ({
    a: s.a.colour,
    b: s.b.colour,
    value: s.a.colour === "blue" ? -2 : s.b.colour === "blue" ? 2 : 0,
  }));
  const statements = STATEMENTS.map((s) => ({
    colour: s.colour,
    value: s.colour === "blue" ? 2 : -2,
  }));
  const r = rawStrengths(sliders, statements);
  assert.equal(r.blue, 100);
  // The other colours only pick up halves from the six pairs not involving blue.
  assert.equal(r.white, Math.round((3 / 24) * 100));
});

const s = (
  w: number,
  u: number,
  b: number,
  r: number,
  g: number,
): Strengths => ({
  white: w,
  blue: u,
  black: b,
  red: r,
  green: g,
});

test("chooseColours applies the 30 and 15 thresholds", () => {
  assert.deepEqual(chooseColours(s(10, 90, 20, 50, 30)), ["blue"]);
  assert.deepEqual(chooseColours(s(10, 90, 20, 60, 30)), ["blue", "red"]);
  assert.deepEqual(chooseColours(s(10, 90, 20, 60, 45)), [
    "blue",
    "red",
    "green",
  ]);
  assert.deepEqual(chooseColours(s(10, 90, 20, 60, 44)), ["blue", "red"]);
  // No third without a second.
  assert.deepEqual(chooseColours(s(10, 90, 20, 59, 58)), ["blue"]);
  // Never more than three.
  assert.deepEqual(chooseColours(s(80, 80, 80, 80, 80)).length, 3);
});

test("clampAdjusted keeps within 20 of raw and 0..100", () => {
  assert.deepEqual(
    clampAdjusted(s(50, 95, 10, 40, 40), s(90, 120, -5, 45, 20)),
    s(70, 100, 0, 45, 20),
  );
});

test("glowOpacity", () => {
  assert.equal(glowOpacity(0), 0.4);
  assert.equal(glowOpacity(100), 1);
  assert.equal(glowOpacity(50), 0.7);
});
