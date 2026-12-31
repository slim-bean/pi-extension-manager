import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

// These exercise the resolved external dependency, not Pi's prebundled CLI.
const run = (source: string) => {
  const child = spawnSync(
    process.execPath,
    ["--max-old-space-size=256", "--expose-gc", "--input-type=module", "-e", source],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      timeout: 20000,
    },
  );
  assert.equal(child.error, undefined, String(child.error));
  assert.equal(child.status, 0, child.stderr);
};

test("resolved matcher compiles disjoint brace rows without repeated full rekey stalls", () => {
  run(`
    import assert from 'node:assert/strict';
    import { Minimatch } from 'minimatch';
    const M = 40, d = 8, alts = [];
    for (let j = 0; j < M; j++) {
      for (const prefix of ['a', 'b']) {
        const row = Array(M).fill('0'); row[j] = prefix + '*'; alts.push(row.join('/'));
      }
    }
    const pattern = '{' + alts.join(',') + '}' + '/{0,1}'.repeat(d);
    const start = performance.now();
    const mm = new Minimatch(pattern);
    const elapsed = performance.now() - start;
    assert.ok(elapsed < 2500, 'brace-row compilation took ' + elapsed + 'ms');
    assert.ok(mm.match(alts[0].replace('a*', 'alpha') + '/0'.repeat(d)));
    assert.ok(!mm.match('not/a/matching/path'));
  `);
});

test("resolved matcher evicts Unicode transitions within a bounded child heap", () => {
  run(`
    import assert from 'node:assert/strict';
    import { Minimatch } from 'minimatch';
    const matchers = ['@(*.txt|*.json)', '@(*.csv|*.tsv)', '@(*.js|*.mjs)', '@(*.md|*.html)'].map(p => new Minimatch(p));
    global.gc(); const baseline = process.memoryUsage().heapUsed;
    let cp = 0x1000;
    for (let i = 0; i < 6400; i++) {
      let name = '';
      for (let j = 0; j < 50; j++) { if (cp === 0xd800) cp = 0xe000; name += String.fromCodePoint(cp++); }
      name += '.txt';
      for (let k = 0; k < matchers.length; k++) assert.equal(matchers[k].match(name), k === 0);
      if ((i + 1) % 400 === 0) global.gc();
    }
    global.gc(); const retained = process.memoryUsage().heapUsed - baseline;
    assert.ok(retained < 50 * 1024 * 1024, 'retained Unicode transitions: ' + retained);
    assert.ok(matchers[0].match('after-eviction.json'));
    assert.ok(!matchers[0].match('after-eviction.csv'));
  `);
});
