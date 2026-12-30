import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inventory } from "../src/inventory.ts";

test("over-complex exclusion patterns fail inventory closed", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pi-manager-glob-limit-"));
  try {
    await writeFile(
      join(dir, "package.json"),
      JSON.stringify({
        name: "pi-safe",
        version: "1.0.0",
        repository: "https://github.com/owner/pi-safe",
      }),
    );
    const entry = join(dir, "index.ts");
    await writeFile(entry, "export {};\n");
    await assert.rejects(
      inventory(
        [],
        [],
        {
          user: { extensions: [entry, `!${join(dir, "?(a)".repeat(257))}`] },
          project: {},
        },
        dir,
        join(dir, "agent"),
      ),
      /pattern has too many extglobs/,
    );
    // A bad exclusion must not poison a subsequent valid discovery.
    const result = await inventory(
      [],
      [],
      { user: { extensions: [entry, `!${entry}`] }, project: {} },
      dir,
      join(dir, "agent"),
    );
    assert.equal(result.length, 1);
    assert.equal(result[0].filtered, true);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("numeric ranges inside repeated and negated extglobs filter actual resources", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pi-manager-range-extglob-"));
  try {
    // Brace expansion means *(1) OR *(2) ... OR *(100), not *(1|2|...|100).
    // Thus repeated 5s match, mixed 5/10 does not, and negations form a union.
    const values = ["5", "555", "510", "0"];
    const entries: string[] = [];
    for (const value of values) {
      const root = join(dir, value);
      await mkdir(root);
      await writeFile(
        join(root, "package.json"),
        JSON.stringify({ name: `pi-${value}`, repository: `https://github.com/owner/pi-${value}` }),
      );
      const entry = join(root, "index.ts");
      await writeFile(entry, "export {};\n");
      entries.push(entry);
    }
    for (const [pattern, expected] of [
      ["*({1..100})", [true, true, false, false]],
      ["+({1..100})", [true, true, false, false]],
      ["!({1..100})", [true, true, true, true]],
      ["@(*({1..100}))", [true, true, false, false]],
    ] as const) {
      const result = await inventory(
        [],
        [],
        { user: { extensions: [...entries, `!${join(dir, pattern, "index.ts")}`] }, project: {} },
        dir,
        join(dir, "agent"),
      );
      assert.deepEqual(
        result.map((item) => item.filtered),
        [...expected],
        pattern,
      );
      assert.ok(result.every((item) => !item.missing));
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("globstar exclusions backtrack across repeated directories without leaking matches", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pi-manager-globstar-"));
  try {
    const root = join(dir, "pi-globstar");
    await mkdir(root);
    await writeFile(
      join(root, "package.json"),
      JSON.stringify({ name: "pi-globstar", repository: "https://github.com/owner/pi-globstar" }),
    );
    const entries: string[] = [];
    for (const path of ["a/b/a/b/a/b/target.ts", "a/b/a/b/other.ts"]) {
      const entry = join(root, path);
      await mkdir(join(entry, ".."), { recursive: true });
      await writeFile(entry, "export {};\n");
      entries.push(entry);
    }
    for (const pattern of ["**/a/**/b/**/a/**/target.ts", "**/a/**/b/**/missing.ts"]) {
      const result = await inventory(
        [],
        [],
        { user: { extensions: [...entries, `!${join(root, pattern)}`] }, project: {} },
        dir,
        join(dir, "agent"),
      );
      assert.equal(result.length, 2);
      assert.deepEqual(
        result.map((item) => item.filtered),
        [pattern.endsWith("target.ts"), false],
      );
      assert.ok(result.every((item) => !item.missing));
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("brace alternatives cannot join unmatched brackets into a character class", async () => {
  const root = await mkdtemp(join(tmpdir(), "pi-manager-bracket-alternatives-"));
  try {
    await writeFile(
      join(root, "package.json"),
      JSON.stringify({ name: "pi-brackets", repository: "https://github.com/owner/pi-brackets" }),
    );
    const entries = ["[a.ts", "xb].ts", "a.ts", "b.ts"].map((name) => join(root, name));
    for (const entry of entries) await writeFile(entry, "export {};\n");
    // Expansion yields *[a.ts OR *b].ts. The first unmatched '[' must
    // remain literal, never consume the ']' from the second alternative.
    const result = await inventory(
      [],
      [],
      { user: { extensions: [...entries, `!${join(root, "{*[a,*b]}.ts")}`] }, project: {} },
      root,
      join(root, "agent"),
    );
    assert.equal(result.length, 4);
    assert.deepEqual(
      result.map((item) => item.filtered),
      [true, true, false, false],
    );
    assert.ok(result.every((item) => !item.missing));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

// Exercise the actual inventory filter rather than minimatch in isolation:
// hidden checkout directories must not disable the user's exclusion rules.
test("resource exclusion globs retain dot-directory, brace, and extglob semantics", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pi-manager-globs-"));
  try {
    const entries: string[] = [];
    for (const name of ["pi-a", "pi-b", "pi-c"]) {
      const root = join(dir, ".checkouts", name);
      await mkdir(join(root, "src"), { recursive: true });
      await writeFile(
        join(root, "package.json"),
        JSON.stringify({ name, version: "1.0.0", repository: `https://github.com/owner/${name}` }),
      );
      const entry = join(root, "src", "index.ts");
      await writeFile(entry, "export {};\n");
      entries.push(entry);
    }
    for (const pattern of ["{pi-a,pi-b}", "@(pi-a|pi-b)", "!(pi-c)", "pi-[ab]"]) {
      const result = await inventory(
        [],
        [],
        {
          user: { extensions: [...entries, `!${join(dir, "**", pattern, "src", "*.ts")}`] },
          project: {},
        },
        dir,
        join(dir, "agent"),
      );
      assert.deepEqual(
        result.map(({ id, filtered, missing }) => ({ id, filtered, missing })),
        [
          { id: "owner/pi-a", filtered: true, missing: false },
          { id: "owner/pi-b", filtered: true, missing: false },
          { id: "owner/pi-c", filtered: false, missing: false },
        ],
        pattern,
      );
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("zero-padded brace steps do not pad resource names", async () => {
  const root = await mkdtemp(join(tmpdir(), "pi-manager-padded-step-"));
  try {
    await writeFile(
      join(root, "package.json"),
      JSON.stringify({ name: "pi-step", repository: "https://github.com/owner/pi-step" }),
    );
    const names = ["1.ts", "3.ts", "9.ts", "01.ts", "03.ts", "09.ts"];
    const entries = names.map((name) => join(root, name));
    for (const entry of entries) await writeFile(entry, "export {};\n");
    // Only endpoints define padding: a padded increment still means step 2.
    const result = await inventory(
      [],
      [],
      { user: { extensions: [...entries, `!${join(root, "{1..10..02}.ts")}`] }, project: {} },
      root,
      join(root, "agent"),
    );
    assert.deepEqual(
      result.map((item) => item.filtered),
      [true, true, true, false, false, false],
    );
    assert.ok(result.every((item) => !item.missing));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
