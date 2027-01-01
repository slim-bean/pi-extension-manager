import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const local = createRequire(import.meta.url);
const { minimatch } = local("minimatch");

test("JSON proto options cannot poison a later independent default match", () => {
  const pattern = "private-cache-isolation-20261206.txt";
  const file = pattern.toUpperCase();
  const options = JSON.parse('{"__proto__":{"nocase":true}}');
  assert.equal(minimatch(file, pattern, options), false);
  assert.equal(minimatch(file, pattern), false);
  assert.equal(minimatch(file, pattern, { nocase: true }), true);
  assert.equal(minimatch(file, pattern), false);
  assert.equal(Object.hasOwn(Object.prototype, "nocase"), false);
});

test("inherited legitimate options are snapshotted without cross-caller leakage", () => {
  const pattern = "inherited-options-isolation-20261206.txt";
  const file = pattern.toUpperCase();
  const prototype = { nocase: true };
  const options = Object.create(prototype);
  assert.equal(minimatch(file, pattern, options), true);
  prototype.nocase = false;
  assert.equal(minimatch(file, pattern, options), false);
  assert.equal(minimatch(file, pattern), false);
  assert.equal(minimatch(file, pattern, { nocase: true }), true);
});

test("normalized inherited options stay isolated when the JSON cache key is used", () => {
  const pattern = "normalized-inherited-cache-é.txt";
  const file = pattern.toUpperCase().normalize("NFD");
  const prototype = { nocase: true };
  const options = Object.assign(Object.create(prototype), { normalize: "NFC" });
  assert.equal(minimatch(file, pattern, options), true);
  prototype.nocase = false;
  assert.equal(minimatch(file, pattern, options), false);
  assert.equal(minimatch(file, pattern, { normalize: "NFC" }), false);
  assert.equal(minimatch(file, pattern, { normalize: "NFC", nocase: true }), true);
});

test("magic dot classes cannot select current or parent directories", () => {
  for (const dot of [false, true]) {
    assert.equal(minimatch(".", "[.]", { dot }), false);
    assert.equal(minimatch("..", "[.][.]", { dot }), false);
    assert.equal(minimatch(".", ".", { dot }), true);
    assert.equal(minimatch("..", "..", { dot }), true);
    assert.equal(minimatch(".config", "[.]config", { dot }), dot);
  }
});

test("optimized star alternatives retain explicitly selected hidden resources", () => {
  const pattern = "{*,@(.env|.npmrc)}";
  for (const optimizationLevel of [1, 2]) {
    for (const file of ["index.ts", ".env", ".npmrc"]) {
      assert.equal(minimatch(file, pattern, { optimizationLevel }), true);
    }
    assert.equal(minimatch(".secret", pattern, { optimizationLevel }), false);
  }
});
