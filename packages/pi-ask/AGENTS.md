# AGENTS.md

Guidance for agents working in this repository.

## Project scope

This repo builds a **pi.dev extension** that adds an `ask` / interview-style user question flow.

Primary deliverables:

- `src/` — implementation
- `tests/` — behavior coverage
- `docs/` — contract and architecture

## Project goals

Optimize for:

1. **pi-native design**
   - prefer `pi.registerTool()`
   - prefer `ctx.ui.custom()` for complex flows
   - keep results compatible with normal pi tool results

2. **testable architecture**
   - keep state logic in plain TypeScript modules
   - keep pi/TUI wiring thin
   - prefer testing transitions and serialization over terminal rendering details

3. **small docs, clear code**
   - keep implementation consistent with `docs/contract.md`
   - update docs when behavior changes materially
   - keep docs focused on contracts and boundaries, not line-by-line explanations

## Tech stack

- TypeScript
- Bun
- Biome
- pi extension APIs from `@earendil-works/pi-coding-agent`
- TUI components from `@earendil-works/pi-tui`
- TypeBox for tool schemas

## Commands

Run these scripts from this package or use `bun run --filter @geoqiao/pi-ask <script>` from the workspace root.

- `bun run check` runs read-only Ultracite checks.
- `bun run check:ci` runs read-only Biome CI checks.
- `bun run typecheck` runs the TypeScript checker.
- `bun run test` runs the Node test suite.
- `bun run pack:check` previews package contents.
- `bun run format`, `bun run lint`, and `bun run fix` can write changes.

Load the extension locally with `pi -e ./src/index.ts`.

## File-specific guidance

### `src/`

- keep implementation in TypeScript only
- preserve the separation between:
  - schema/types
  - state logic
  - UI component logic
  - tool registration
- avoid introducing unnecessary framework abstractions
- prefer small pure helper functions where possible

### 2.0 boundaries

- `src/config.ts` reads existing user-owned settings and applies defaults. Configuration is edit-only and loaded per form or extraction.
- Keep shortcuts fixed. The 2.0 scope removes the settings overlay, versioned migrations, and local inter-extension events. See the [contract](docs/contract.md#configuration-and-20-compatibility).
- Preserve branch replay and recovery, TUI form behavior, the portable RPC flow, and the tool result schema.

### `tests/`

- add or update tests when changing state behavior
- For behavior bug fixes, verify in an isolated copy that the regression test passes with the fix, fails when you revert only the behavior source, and passes again when you restore the fix. Pure documentation changes are exempt.
- prefer focused tests for:
  - question normalization
  - selection behavior
  - tab movement
  - custom answer submission
  - result summarization
  - cancellation behavior

### docs

Keep docs short and synced with the implementation.

- `README.md`: install, run, and use
- `docs/README.md`: docs index
- `docs/contract.md`: external behavior and UX guarantees
- `docs/architecture.md`: module boundaries and invariants
- when the README `last commit` badge uses a `?v=<commit-sha>` cache-busting param, update that SHA when the badge is stale and you are already touching `README.md` for a related docs/release refresh

## Coding expectations

- follow Biome/Ultracite formatting and lint expectations
- prefer explicit, readable code over clever code
- use descriptive names
- use early returns to keep control flow simple
- avoid dead code and generic boilerplate comments
- do not add React/JSX-specific patterns unless the repo actually starts using them

## What to avoid

- do not add unrelated framework guidance or dependencies
- do not add browser/web UI unless the task explicitly requires it
- do not hardcode machine-specific paths
- do not weaken type safety just to silence errors
- do not commit editor-specific files unless they are clearly project-useful

## When changing behavior

Update the relevant docs in the same change:

- usage changes -> `README.md`
- contract or UX changes -> `docs/contract.md`
- module boundary changes -> `docs/architecture.md`

## Preferred workflow

1. read the relevant docs first
2. inspect the existing implementation before refactoring
3. make the smallest coherent change
4. run the read-only checks and tests listed under Commands
5. update docs if behavior or expectations changed
