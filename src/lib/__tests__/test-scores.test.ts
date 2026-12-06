import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  cleanDetails,
  describeScores,
  scoreBars,
  shortOther,
  shortResult,
  testLabel,
} from "../test-scores";

describe("shortResult", () => {
  it("MBTI is the type, with -A or -T if saved", () => {
    assert.equal(shortResult("mbti", { details: { type: "entp-a" } }), "ENTP-A");
    assert.equal(shortResult("mbti", { result: "INFJ" }), "INFJ");
    assert.equal(cleanDetails("mbti", { type: "ABCD" }), null);
  });

  it("Enneagram is the top two by score, else type and wing", () => {
    const scores = { "1": 10, "5": 70, "8": 94, "9": 20 };
    assert.equal(shortResult("enneagram", { details: { type: 8, wing: "8w7", scores } }), "8, 5");
    assert.equal(shortResult("enneagram", { details: { wing: "8w7" } }), "8w7");
    assert.equal(shortResult("enneagram", { result: "4" }), "4");
  });

  it("DISC is the top two letters", () => {
    assert.equal(shortResult("disc", { details: { scores: { D: 80, I: 60, S: 20, C: 40 } } }), "D, I");
    assert.equal(shortResult("disc", { details: { primary: "DI" } }), "D, I");
    assert.equal(shortResult("disc", { details: { primary: "Influence", secondary: "Steadiness" } }), "I, S");
  });

  it("Anatomy of Love is the top two styles", () => {
    const scores = { Explorer: 88, Builder: 40, Director: 71, Negotiator: 55 };
    assert.equal(shortResult("anatomy_of_love", { details: { scores } }), "Explorer, Director");
    assert.equal(shortResult("anatomy_of_love", { result: "Builder" }), "Builder");
  });
});

describe("labels", () => {
  it("joins the name and result", () => {
    assert.equal(testLabel("MBTI", "ENTP", false), "MBTI ENTP");
    assert.equal(testLabel("Anatomy of Love", "Explorer, Director", true), "Anatomy of Love: Explorer, Director");
    assert.equal(testLabel("DISC", null, false), "DISC");
  });

  it("cuts another test's result to 24 characters", () => {
    assert.equal(shortOther("Short"), "Short");
    const cut = shortOther("A rather long result that goes on");
    assert.equal(cut.length <= 24, true);
    assert.equal(cut.endsWith("…"), true);
  });
});

describe("scores", () => {
  it("sorts bars highest first and keeps only known keys", () => {
    const bars = scoreBars("disc", { details: { scores: { Dominance: 30, i: 90, X: 50 } } });
    assert.deepEqual(bars, [
      { label: "Influence", value: 90 },
      { label: "Dominance", value: 30 },
    ]);
  });

  it("describes every score for Claude", () => {
    const line = describeScores("enneagram", {
      details: { type: 8, wing: "8w7", scores: { "8": 94, "5": 70 } },
    });
    assert.equal(line, "Enneagram: 8w7. Scores as percentages: Type 8 94, Type 5 70");
  });
});
