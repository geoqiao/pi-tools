# Architecture

- `src/index.ts` registers the Pi extension. `src/ask-tool.ts` validates and routes calls to the TUI, portable RPC dialogs, or the non-interactive fallback.
- `src/answer-commands.ts` and `src/answer-extraction.ts` handle extraction and replay. `src/ask-payload-store.ts`, `src/pending-ask.ts`, and `src/resume-pending-ask.ts` persist and recover forms on the current branch.
- `src/config.ts` reads current and legacy JSON paths and fills missing or invalid fields from defaults. The fixed input keys and footer hints live in `src/constants/keymaps.ts`. There is no config writer, migration chain, settings overlay, or local event bridge in 2.0.
- `src/normalize.ts` validates and normalizes forms. `src/state.ts` owns navigation, editing, selection, type changes, and completion. TUI and RPC share the answer operations in `src/answers.ts`.
- `src/ui/controller.ts` connects keyboard events, Pi’s editor, review confirmation, and rendering. `src/ui/render.ts` frames the screen. The question and review renderers read state directly.
- `src/result.ts` serializes the form and its elaboration. The continuation derives clarification status from the same items that explain what to clarify. `src/result-format.ts` formats user-message and transcript text.

`tests/state-properties.test.ts` checks cardinality, draft selection, and elaboration consistency with 300 generated action sequences per property. The focused state, controller, rendering, and RPC suites check specific contract examples.
