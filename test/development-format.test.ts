import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { format } from "prettier";

const input = `class ProfileFixture {
  // prettier-ignore
  packages: string[]
}
`;
const expected = `class ProfileFixture {
  // prettier-ignore
  packages: string[];
}
`;

// Exercise the resolved formatter used by `npm run check`, not a mocked printer.
// Ignoring a field's layout must not lose the configured statement terminator.
for (const parser of ["typescript", "babel-ts"]) {
  test(`development formatter terminates ignored TypeScript fields (${parser})`, async () => {
    const config = JSON.parse(
      await readFile(new URL("../.prettierrc.json", import.meta.url), "utf8"),
    );
    const options = { ...config, parser };
    const output = await format(input, options);
    assert.equal(output, expected);
    assert.equal(await format(output, options), expected);
    assert.equal(
      await format(input, { ...options, semi: false }),
      input,
      "an explicit no-semicolon policy must still be respected",
    );
  });
}
