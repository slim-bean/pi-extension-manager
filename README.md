# pi-extension-manager

Discover your GitHub Pi packages and manage them with **`/extensions`**. Uses
Pi's native package manager, with dependency-aware plans and portable profiles.
Requires **Pi 1.0.0+** and Node **22.19+**. Defaults to `slim-bean` repos named `pi-*`.

## Install

For local development, install dependencies in the checkout:

```sh
cd ~/projects/pi-extensions/pi-extension-manager
npm install --ignore-scripts --legacy-peer-deps
```

Add the entry point to the **existing** `extensions` array in
`~/.pi/agent/settings.json` (preserve other entries):

```json
{
  "extensions": ["~/projects/pi-extensions/pi-extension-manager/src/index.ts"]
}
```

Run `/reload` after editing source. This loads directly from the checkout; no
install step is needed. Do not also declare the same extension under `packages`.
`pi install ~/projects/pi-extensions/pi-extension-manager` is an alternative
that also loads in-place, but records a package declaration instead of an
explicit source file.

Install from GitHub (or pin the initial release with `@v0.1.0`):

```sh
pi install git:github.com/slim-bean/pi-extension-manager
```

Run `/reload` in existing sessions, then `/extensions`. `gh` is recommended:
`gh auth login` enables discovery of your private repos. Without `gh`, the public
GitHub API is used (lower rate limits, no private repositories). Failed `gh`
authentication is reported, not silently downgraded to anonymous access.

## Interactive catalog

Only identified Pi packages appear in the catalog and `/extensions list`.
Names are blue, underlined GitHub links in terminals with hyperlink support. Rows show
short descriptions (GitHub description, then `package.json`); the selected row's
summary and installation status also appear below the list for narrow terminals.

A visible loading panel shows a spinner, GitHub discovery and repository-metadata
counts, then installed-package and local-checkout scanning. Cached catalogs skip
GitHub discovery; there is no artificial delay on fast loads.

- **↑/↓** navigate; **Space** stage install/remove; **a** review and apply.
- **Enter** inspect dependencies, readiness checks, and setup guidance.
- **l** choose GitHub or a detected local checkout for a _new_ installation.
- **Tab** switch global/project scope; **/** filter; **r** refresh; **Esc** discard.

Changes require confirmation. Dependencies install first; dependents remove first.
Required dependency removals, cycles, and incompatible versions are blocked.
Existing local installs are recognized and preserved, not replaced with GitHub copies.

```text
/extensions list
/extensions refresh
/extensions install pi-assistant
/extensions remove pi-looper --local
/extensions check pi-search
/extensions update pi-looper
/extensions profile save laptop
/extensions profile apply laptop --local
/extensions profile list
/extensions help
```

The Pi argument menu suggests actions, nested profile actions, and scope flags.
Repository and profile names are entered manually; the completion menu never fetches the catalog.

Default scope is global; `-l`/`--local` selects the current project and requires
Pi project trust. The full screen needs TUI mode; explicit commands also work
in RPC with confirmation dialogs. Use native `pi install/remove` for automation.

## Configuration and dependencies

No configuration is required. Optional config lives at
`<agent-dir>/extension-manager/config.json` (default `~/.pi/agent`):

```json
{
  "schemaVersion": 1,
  "owner": "slim-bean",
  "prefix": "pi-",
  "cacheHours": 24,
  "localRoots": ["~/projects"]
}
```

- [Configuration, portable profiles, and safeguards](docs/configuration.md)
- [Declaring dependencies and setup checks with `pi-manager.json`](docs/metadata.md)

Transitional metadata for `pi-assistant` and `pi-search` is included. Their own
setup/status commands still own conditional browser configuration. The manager
provides guidance and non-executing checks—not configuration-writing wizards yet.
**Installed does not necessarily mean configured or currently loaded.**

Profiles are additive selections you copy between computers; they never export
secrets/local paths or prune extra packages. No automatic cloud sync is implemented.
Local files are never deleted, dirty managed checkouts are protected, and partial
failures are reported without pretending to offer transactional rollback.

## Development

```sh
npm install --ignore-scripts --legacy-peer-deps
npm run dev:link-host   # reuse installed Pi/pi-tui; do not bundle duplicate host copies
npm run check          # formatting, strict types, fixtures + isolated integration tests
```

Tests never mutate real Pi settings, credentials, browser profiles, or installations.
The development formatter regression checks ignored TypeScript field terminators,
idempotence, and explicit no-semicolon configuration with both TypeScript parsers.
Inventory fixtures cover numeric brace ranges inside repeated, negated, and nested
exclusion extglobs, so filtered resources retain normal brace-expansion semantics.
Repeated-directory globstar fixtures check backtracking and nonmatching exclusions;
dependency-boundary tests check inherited options with normalized matcher cache keys.
See [AGENTS.md](AGENTS.md) for implementation boundaries.

Minimatch 11.0.28 retains the [shared-cache isolation fix](https://github.com/advisories/GHSA-3924-r96c-gp9w)
and the [compile-time denial-of-service fix](https://github.com/advisories/GHSA-p9q2-3w37-w9wr).
It also corrects dot-class matching and optimized hidden-resource alternatives.
Inventory regression fixtures verify that unmatched brackets in separate brace
alternatives stay literal instead of accidentally forming a character class.
Development tooling uses TypeScript 7.1.2 and Prettier 3.10.3. This source update
does not change an independently installed Pi host.

### 0.2.7 — 2027-01-01

- Update minimatch from 11.0.27 to 11.0.28; resolved transitive artifacts are unchanged.
- Add dependency-boundary regressions for literal current/parent directories and
  optimized alternatives that explicitly select hidden resources. Both regressions
  fail with 11.0.27 and pass with 11.0.28.
- The resolved lockfile audit reports no known advisories. This does not audit or
  change bundled dependencies in an independently installed Pi host.

### 0.2.5 — 2026-12-30

- Update minimatch to 11.0.23 and its eligible matcher/brace-expansion dependencies.
- Cover padded numeric range increments in real inventory exclusion fixtures:
  `{1..10..02}` selects unpadded resource names, not `01`, `03`, or `09`.
- Known limitation: [GHSA-p9q2-3w37-w9wr](https://github.com/advisories/GHSA-p9q2-3w37-w9wr)
  (moderate compile-time denial of service) still affects this version. The upstream
  11.0.25 fix reaches the 120-hour dependency cooldown on **2026-12-30 at
  21:29:13.651 UTC**; its full resolved graph must also pass that gate. This update
  does not mitigate the advisory or change an installed Pi host.
