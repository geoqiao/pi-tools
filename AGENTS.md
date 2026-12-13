# AGENTS.md

Guidance for agents working in this monorepo.

## Maintenance scope

- Maintain only `packages/pi-ask` (`@geoqiao/pi-ask`). Follow its package-local `AGENTS.md`.
- `packages/paseo-btw` and `packages/pi-usage` are retired and kept for existing users and historical reference. Change them only on explicit request.
- Preserve `pi-usage` privacy and provenance when reviewing historical behavior or carrying out an authorized change. Source retrieval may use the network. Collected usage must never be uploaded. Keep HTML self-contained and retain vendored parser attribution and price provenance.

The packages are published independently. Do not introduce runtime coupling between them unless a
task explicitly requires it.

## Commands

```bash
bun install
bun run test
bun run typecheck
bun run pack:check
```

Use `bun run --filter <package-name> <script>` for focused verification. Update package-local docs for
behavior changes and the root README only for workspace-level changes.

## Releases

Use Changesets for user-facing package changes. The root package is private and must never be
published.
