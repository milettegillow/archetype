import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ALL_CHARACTERS,
  FILM_FRANCHISES,
  FRANCHISES,
  TV_FRANCHISES,
} from "../../data/franchises";
import { readCharacter } from "../franchise";
import { slugify } from "../tests";

describe("static franchises", () => {
  it("has 10 film and 8 TV franchises of 8 characters each", () => {
    assert.equal(FILM_FRANCHISES.length, 10);
    assert.equal(TV_FRANCHISES.length, 8);
    for (const f of FRANCHISES) assert.equal(f.characters.length, 8, f.name);
    assert.equal(ALL_CHARACTERS.length, 144);
  });

  it("slugs match names", () => {
    for (const f of FRANCHISES) assert.equal(f.slug, slugify(f.name));
  });

  it("every character is valid and every name is unique", () => {
    for (const c of ALL_CHARACTERS) assert.ok(readCharacter(c), c.name);
    const names = ALL_CHARACTERS.map((c) => c.name.toLowerCase());
    assert.equal(new Set(names).size, names.length);
  });
});
