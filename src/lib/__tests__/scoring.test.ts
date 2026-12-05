import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { colourScore, compareRows, rankedScore, snapTraitScore, systemsScore } from "../scoring";

describe("colourScore", () => {
  it("three user colours: all three, two shared, fewer", () => {
    assert.equal(colourScore(["blue", "black", "red"], ["red", "blue", "black"]), 1);
    assert.equal(colourScore(["blue", "black", "red"], ["blue", "black"]), 0.5);
    assert.equal(colourScore(["blue", "black", "red"], ["blue", "red", "green"]), 0.5);
    assert.equal(colourScore(["blue", "black", "red"], ["blue"]), 0);
    assert.equal(colourScore(["blue", "black", "red"], ["white", "green"]), 0);
  });

  it("two user colours: exact pair, pair plus one, anything else", () => {
    assert.equal(colourScore(["blue", "black"], ["black", "blue"]), 1);
    assert.equal(colourScore(["blue", "black"], ["blue", "black", "red"]), 0.5);
    assert.equal(colourScore(["blue", "black"], ["blue"]), 0);
    assert.equal(colourScore(["blue", "black"], ["blue", "red"]), 0);
    assert.equal(colourScore(["blue", "black"], ["blue", "red", "green"]), 0);
  });

  it("one user colour: exact, plus one other, anything else", () => {
    assert.equal(colourScore(["green"], ["green"]), 1);
    assert.equal(colourScore(["green"], ["green", "white"]), 0.5);
    assert.equal(colourScore(["green"], ["green", "white", "red"]), 0);
    assert.equal(colourScore(["green"], ["white"]), 0);
  });
});

describe("rankedScore", () => {
  const user = { primary: "air", secondary: "fire" };
  it("scores primary, secondary and neither", () => {
    assert.equal(rankedScore(user, "air"), 1);
    assert.equal(rankedScore(user, "fire"), 0.5);
    assert.equal(rankedScore(user, "water"), 0);
  });
});

describe("systemsScore", () => {
  it("adds colour, element and house", () => {
    const user = {
      colours: ["blue", "black"] as ("blue" | "black")[],
      element: { primary: "air", secondary: "fire" },
      house: { primary: "Ravenclaw", secondary: "Slytherin" },
    };
    const character = {
      colours: ["blue", "black", "red"] as ("blue" | "black" | "red")[],
      element: { primary: "air", secondary: "water" },
      house: { primary: "Slytherin", secondary: "Ravenclaw" },
    };
    assert.equal(systemsScore(user, character), 0.5 + 1 + 0.5);
  });
});

describe("snapTraitScore", () => {
  it("snaps to 0, 0.5 or 1", () => {
    assert.equal(snapTraitScore(0.4), 0.5);
    assert.equal(snapTraitScore(0.8), 1);
    assert.equal(snapTraitScore(2), 1);
    assert.equal(snapTraitScore(-1), 0);
    assert.equal(snapTraitScore("x"), 0);
  });
});

describe("compareRows", () => {
  it("sorts by total, then traits, then core fit", () => {
    const rows = [
      { name: "a", total: 6, traits: 4, core_fit: 0.5 },
      { name: "b", total: 7, traits: 3, core_fit: 0.1 },
      { name: "c", total: 6, traits: 4, core_fit: 0.9 },
      { name: "d", total: 6, traits: 5, core_fit: 0.2 },
    ];
    assert.deepEqual(
      [...rows].sort(compareRows).map((r) => r.name),
      ["b", "d", "c", "a"],
    );
  });
});
