# Contributing

Thanks for contributing to the `pi-tools` monorepo.

## Development setup

Install dependencies:

```bash
bun install
```

Run pi-ask locally:

```bash
bun run --filter @geoqiao/pi-ask dev
```

## Contribution flow: chill mode

This project is open source because I care about it, and it makes me happy when it helps people. I still cannot promise rapid reviews or a traditional pull-request turnaround.

Please open an issue for ideas, bugs, and proposed changes. If you already have code, link to your fork or branch with the change set. I will review it carefully when I have time, then either incorporate the forked changes or implement the idea myself.

I value contributions and will do my best to credit helpful work with a shout-out, a co-authored commit, or another fitting form of attribution.

## Validation

Before sharing a change set, please run:

```bash
bun run format
bun run typecheck
bun run test
bun run pack:check
```

You can also run the repo-wide check:

```bash
bun run check
```

## Commit messages

This repo uses conventional commits and Changesets.

Recommended flow:

```bash
bun run commit
```

Examples:

- `feat: add preview question footer hint`
- `fix: preserve option notes when toggling selection`
- `docs: clarify npm install flow`

Conventional commit types matter because releases are generated automatically from commit history.

For a user-facing package change, also run `bun run changeset` and select only the affected package.

Bun installs workspace dependencies and runs scripts. The test scripts run on Node.js, and
Changesets publishes through npm trusted publishing. Use `bun run pack:check` to preview the npm
packages. Published manifests must use npm-compatible dependency versions because npm leaves
`workspace:` ranges as written.

## Scope of changes

Please keep changes focused:

- state logic in plain TypeScript modules
- pi/TUI wiring thin
- tests updated when behavior changes materially
- docs updated when public behavior or usage changes materially

## Sharing changes

A useful issue with a linked fork should include:

- a clear summary of the change
- why the change matters
- tests for behavior changes
- docs updates when user-facing behavior changes
