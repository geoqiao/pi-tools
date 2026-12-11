import assert from "node:assert/strict";
import test from "node:test";
import { Editor } from "@earendil-works/pi-tui";
import { type DEFAULT_ASK_CONFIG, normalizeAskConfig } from "../src/config.ts";
import { getInputCommand } from "../src/constants/keymaps.ts";
import {
	createInitialState,
	enterInputMode,
	enterQuestionNoteMode,
} from "../src/state.ts";
import type { AskParams, AskResult } from "../src/types.ts";
import { runAskFlow } from "../src/ui/controller.ts";
import { DIRTY_DISMISS_NOTICE } from "../src/ui/dismiss-guard.ts";

const question = {
	id: "q1",
	prompt: "Question?",
	options: [{ value: "a", label: "A" }],
};
const params = { questions: [question] };
const ESC = "\x1b";
const CTRL_C = "\u0003";

test("arrows and tab navigate from empty editors and stay in editors with text", () => {
	const state = createInitialState(params);
	const keys = [
		["\x1b[A", "editMoveOption", -1],
		["\x1b[B", "editMoveOption", 1],
		["\x1b[C", "editMoveTab", 1],
		["\x1b[D", "editMoveTab", -1],
		["\t", "editMoveTab", 1],
		["\x1b[Z", "editMoveTab", -1],
	] as const;
	for (const editor of [
		enterInputMode(state, "q1"),
		enterQuestionNoteMode(state, "q1"),
	]) {
		for (const [key, kind, delta] of keys) {
			assert.deepEqual(getInputCommand(editor, key), { kind, delta });
			assert.deepEqual(getInputCommand(editor, key, "draft"), {
				kind: "delegateToEditor",
			});
		}
		assert.deepEqual(getInputCommand(editor, ESC), { kind: "editClose" });
		assert.deepEqual(getInputCommand(editor, "?"), {
			kind: "delegateToEditor",
		});
		assert.deepEqual(getInputCommand(editor, CTRL_C), { kind: "dismiss" });
	}
	assert.deepEqual(getInputCommand(state, CTRL_C), { kind: "dismiss" });
});

test("fixed shortcuts use n for option notes, Shift+N for question notes, and t for type", () => {
	const state = createInitialState(params);
	for (const [key, kind] of [
		["n", "openOptionNote"],
		["N", "openQuestionNote"],
		["t", "changeQuestionType"],
		["?", "ignore"],
	]) {
		assert.deepEqual(getInputCommand(state, key), { kind });
	}
});

interface FormComponent {
	focused: boolean;
	handleInput(data: string): void;
	invalidate(): void;
	render(width: number): string[];
}

function openForm(
	form: AskParams = params,
	behaviour: Partial<typeof DEFAULT_ASK_CONFIG.behaviour> = {}
) {
	let component: FormComponent | undefined;
	const theme = {
		bg: (_color: string, text: string) => text,
		fg: (_color: string, text: string) => text,
		bold: (text: string) => text,
	};
	const ctx = {
		cwd: process.cwd(),
		mode: "tui",
		ui: {
			custom(callback: (...args: unknown[]) => FormComponent) {
				return new Promise<AskResult>((resolve) => {
					component = callback(
						{
							terminal: { rows: 28 },
							requestRender() {
								// Tests render on demand.
							},
						},
						theme,
						{},
						resolve
					);
				});
			},
		},
	};
	const config = normalizeAskConfig({
		behaviour,
		notifications: { enabled: false },
	});
	const result = runAskFlow(ctx as never, form, { settings: { config } });
	assert(component);
	return { component, result };
}

test("ask flow forwards focus and invalidation to its editor", async (t) => {
	const invalidate = t.mock.method(Editor.prototype, "invalidate");
	const { component, result } = openForm();
	component.focused = true;
	assert.equal(component.focused, true);
	component.focused = false;
	assert.equal(component.focused, false);
	component.invalidate();
	assert.equal(invalidate.mock.callCount(), 1);
	component.handleInput(ESC);
	assert.equal((await result).cancelled, true);
});

test("native Enter submits a custom answer and saves option notes", {
	timeout: 1000,
}, async () => {
	const { component, result } = openForm();
	for (const key of ["n", "Note", "\r", "2", "Custom answer", "\r", "2", "2"]) {
		component.handleInput(key);
	}
	const answer = await result;
	assert.equal(answer.mode, "elaborate");
	assert.equal(answer.answers.q1.customText, "Custom answer");
	assert.equal(answer.elaboration?.items[0]?.note, "Note");
});

test("auto-submit and single-press review each complete through number keys", {
	timeout: 1000,
}, async () => {
	const auto = openForm(params, { autoSubmitWhenAnsweredWithoutNotes: true });
	auto.component.handleInput("1");
	assert.deepEqual((await auto.result).answers.q1.values, ["a"]);

	const manual = openForm(params, { doublePressReviewShortcuts: false });
	manual.component.handleInput("1");
	manual.component.handleInput("1");
	assert.deepEqual((await manual.result).answers.q1.values, ["a"]);
});

test("dirty-dismiss notice stays on its tab and requires repeating the same action", {
	timeout: 1000,
}, async () => {
	const { component, result } = openForm({
		questions: [
			{ ...question, type: "multi" },
			{ ...question, id: "q2" },
		],
	});
	component.handleInput("1");
	component.handleInput(ESC);
	assert(
		component.render(80).some((line) => line.includes(DIRTY_DISMISS_NOTICE))
	);
	component.handleInput("\x1b[B");
	assert(
		component.render(80).some((line) => line.includes(DIRTY_DISMISS_NOTICE))
	);
	component.handleInput("\t");
	assert(
		!component.render(80).some((line) => line.includes(DIRTY_DISMISS_NOTICE))
	);

	component.handleInput(ESC);
	component.handleInput(CTRL_C);
	assert(
		component.render(80).some((line) => line.includes(DIRTY_DISMISS_NOTICE))
	);
	component.handleInput(CTRL_C);
	assert.equal((await result).cancelled, true);
});
