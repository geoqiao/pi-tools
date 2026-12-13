<div align="center">

<img src="docs/assets/pi-tools-logo-v1.png" alt="pi-tools — a lime-green pixel toolbox and wordmark on a dark background" width="640">

# pi-tools

**Focused packages for better conversations and cleaner workflows in [Pi](https://pi.dev).**

[![CI](https://github.com/geoqiao/pi-tools/actions/workflows/ci.yml/badge.svg)](https://github.com/geoqiao/pi-tools/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-2f855a.svg)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/geoqiao/pi-tools?style=flat)](https://github.com/geoqiao/pi-tools/stargazers)

</div>

> **Maintenance status.** Only [`pi-ask`](packages/pi-ask) is actively maintained. [`paseo-btw`](packages/paseo-btw), [`pi-usage`](packages/pi-usage), and [`pi-opencode-free`](packages/pi-opencode-free) are no longer maintained. Their existing releases remain available.

> **Guides & Setup Notes:** [Paseo Complete Setup & Usage Guide (中文)](https://geoqiao.me/blog/paseo-guide/) · [Pi Agent Setup List (2026-10)](https://geoqiao.me/blog/whats-on-my-pi-agent-october-2026/)
> **Project Page:** [pi-tools on geoqiao.me](https://geoqiao.me/projects/pi-tools/)

`pi-tools` is a small monorepo for independently published Pi packages. Each package has its own
version, manifest, documentation, tests, and release history—install only the tool you need.

## Pick a tool

### Ask better — [`@geoqiao/pi-ask`](packages/pi-ask)

[![npm version](https://img.shields.io/npm/v/@geoqiao/pi-ask?color=cb3837)](https://www.npmjs.com/package/@geoqiao/pi-ask)
[![npm downloads](https://img.shields.io/npm/dm/@geoqiao/pi-ask)](https://www.npmjs.com/package/@geoqiao/pi-ask)
[![Pi package](https://img.shields.io/badge/Pi-package-6b4eff)](https://pi.dev/packages/@geoqiao/pi-ask)

Turn ambiguity into structured answers. `pi-ask` gives agents a native `ask_user` tool with a rich
terminal UI and a portable Pi RPC fallback.

- Tabbed single-select, multi-select, and preview questions
- Optional recommendation markers that never preselect an answer
- Free-form answers, notes, review, and elaboration flows
- Native `@` file references and configurable keymaps
- `/answer` and replay commands for questions that started as plain text
- Recovery of interrupted `ask_user` forms after startup, resume, or fork

```bash
pi install npm:@geoqiao/pi-ask
```

<a href="packages/pi-ask">
  <img src="packages/pi-ask/docs/media/pi-ask-demo.gif" alt="pi-ask structured question flow demo" width="900">
</a>

[Read the package guide →](packages/pi-ask)

> `@geoqiao/pi-ask` is an independently maintained continuation of
> [`eko24ive/pi-ask`](https://github.com/eko24ive/pi-ask), preserving its history, license, and
> attribution.

---

### Keep moving — [`@geoqiao/paseo-btw`](packages/paseo-btw)

[![npm version](https://img.shields.io/npm/v/@geoqiao/paseo-btw?color=cb3837)](https://www.npmjs.com/package/@geoqiao/paseo-btw)
[![npm downloads](https://img.shields.io/npm/dm/@geoqiao/paseo-btw)](https://www.npmjs.com/package/@geoqiao/paseo-btw)
[![Pi package](https://img.shields.io/badge/Pi-package-6b4eff)](https://pi.dev/packages/@geoqiao/paseo-btw)

Open a lightweight side conversation in [Paseo](https://paseo.sh/) without interrupting the main
task. The side agent runs in the same workspace and appears in the Subagents track.

- Native `/btw` and `/paseo-btw` commands for zero-parent-turn launches in Pi
- Inherits the parent provider, model, thinking mode, and bounded context by default
- Portable Agent Skill fallback for Pi, Codex, Claude Code, and other compatible clients
- Persistent controls for model and context inheritance

```bash
pi install npm:@geoqiao/paseo-btw
```

For Agent Skills clients that cannot load Pi extensions:

```bash
npx skills add geoqiao/pi-tools --skill paseo-btw --agent '*' -g
```

[Read the package guide →](packages/paseo-btw)

---

### Keep usage private — [`@geoqiao/pi-usage`](packages/pi-usage)

[![npm version](https://img.shields.io/npm/v/@geoqiao/pi-usage?color=cb3837)](https://www.npmjs.com/package/@geoqiao/pi-usage)
[![npm downloads](https://img.shields.io/npm/dm/@geoqiao/pi-usage)](https://www.npmjs.com/package/@geoqiao/pi-usage)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A5%2022.15-417e38)](https://nodejs.org/)

See where your AI coding tokens and estimated costs go. Analyze 33 data sources locally and
open a self-contained HTML dashboard—no account, background service, or web server required.
Source retrieval may use the network; collected usage is never uploaded. Costs are estimates,
not actual bills.

| Explore | What you get |
|---|---|
| Usage dashboard | Date, tool, model, and project filters with token/cost trends |
| Daily distributions | Percentiles for typical and high-usage days |
| Model pricing | Compare the same usage under different model rates |
| Export and review | CSV / JSON exports and offline HTML snapshots |

Install in Pi, then run `/usage-report` (or `/usage-report 30` for the last 30 days):

```bash
pi install npm:@geoqiao/pi-usage
```

Requires Node.js ≥ 22.15. Run `/reload` in an already-open Pi session. You can also generate a
report without Pi:

```bash
npx @geoqiao/pi-usage --days 90
```

<a href="packages/pi-usage">
  <img src="packages/pi-usage/docs/media/pi-usage-dashboard.png" alt="Pi Usage dashboard with token trends, usage rankings, and filters" width="900">
</a>

[Read the package guide →](packages/pi-usage)

### OpenCode free models — [`@geoqiao/pi-opencode-free`](packages/pi-opencode-free)

Use OpenCode's free models as a native Pi provider, with cached model discovery,
Chat Completions and Responses streaming, and Pi-owned tools and compaction.
This unofficial compatibility package remains subject to OpenCode's access policy.

```bash
pi install npm:@geoqiao/pi-opencode-free
```

[Read the package guide →](packages/pi-opencode-free)

## Workspace

```text
packages/
├── pi-ask/      # Interactive clarification tool and ask-user skill
├── paseo-btw/   # Paseo side-conversation extension, CLI, and portable skill
├── pi-usage/    # Local usage analytics, HTML reports, Pi command, and CLI
└── pi-opencode-free/ # Native OpenCode free-model provider and catalog refresh
```

The packages share repository tooling but have no runtime coupling. Installing or releasing one
does not install or release the others.

## Development

Requires Node.js and [Bun](https://bun.com/).

```bash
bun install
bun run test
bun run typecheck
bun run pack:check
```

Run a focused check with a package filter:

```bash
bun run --filter @geoqiao/pi-ask test
bun run --filter @geoqiao/paseo-btw test
bun run --filter @geoqiao/pi-usage test
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the full contribution and release workflow.

## Releases

[Changesets](https://github.com/changesets/changesets) versions and publishes each package
independently. Add a changeset for user-facing package changes:

```bash
bun run changeset
```

Publishing runs through the repository's GitHub Actions release workflow and npm trusted
publishing, so released artifacts can carry verifiable provenance. The root workspace is private
and is never published.

## License

[MIT](LICENSE) © Geo Qiao. Individual package attribution is preserved in each package directory.
