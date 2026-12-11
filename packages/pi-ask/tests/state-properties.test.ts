import assert from "node:assert/strict";
import test from "node:test";
import fc from "fast-check";
import {
	renderResultText,
	summarizeResult,
	toAskResult,
} from "../src/result.ts";
import { createInitialState, reduceAskState } from "../src/state.ts";
import type {
	AskAction,
	AskElaborationItem,
	AskQuestionType,
	AskResultAnswer,
	AskState,
} from "../src/types.ts";

const NUM_RUNS = 300;
const TYPES = ["single", "multi", "preview"] as const;
const IDS = ["first", "second", "third"] as const;
const VALUES = ["a", "b", "c"] as const;

const direction = fc.constantFrom(-1 as const, 1 as const);
const text = fc.oneof(
	fc.string({ minLength: 1, maxLength: 24 }),
	fc.constantFrom("", " ", "\t\n")
);
const questionId = fc.constantFrom(...IDS);

const action: fc.Arbitrary<AskAction> = fc.oneof(
	fc.record({ type: fc.constant("MOVE_TAB"), delta: direction }),
	fc.record({ type: fc.constant("MOVE_OPTION"), delta: direction }),
	fc.record({
		type: fc.constant("CHANGE_QUESTION_TYPE"),
		confirmed: fc.boolean(),
	}),
	fc.record({ type: fc.constant("OPEN_INPUT"), questionId }),
	fc.record({
		type: fc.constant("SAVE_INPUT"),
		value: text,
		submit: fc.boolean(),
	}),
	fc.record({ type: fc.constant("OPEN_QUESTION_NOTE"), questionId }),
	fc.record({
		type: fc.constant("OPEN_OPTION_NOTE"),
		questionId,
		optionValue: fc.constantFrom(...VALUES),
	}),
	fc.record({ type: fc.constant("SAVE_NOTE"), value: text }),
	fc.record({
		type: fc.constant("NUMBER_SHORTCUT"),
		digit: fc.integer({ min: 1, max: 9 }),
	}),
	fc.constantFrom(
		{ type: "TOGGLE_MULTI" },
		{ type: "CONFIRM" },
		{ type: "CANCEL" }
	)
);

const actions = fc.array(action, { minLength: 1, maxLength: 30 });
const type = fc.constantFrom(...TYPES);
const questionTypes = fc.tuple(type, type, type);

function form(types: readonly AskQuestionType[]): AskState {
	return createInitialState({
		questions: IDS.map((id, index) => ({
			id,
			label: `Question ${id}`,
			prompt: `Pick an answer for ${id}`,
			type: types[index],
			options: VALUES.map((value) => ({
				value,
				label: `Option ${value.toUpperCase()}`,
				preview: `Preview ${value}`,
			})),
		})),
	});
}

function assertSingleSelectCardinality(
	initial: AskState,
	sequence: AskAction[]
) {
	let state = initial;
	for (const next of sequence) {
		state = reduceAskState(state, next);
		const serialized = toAskResult(state);
		for (const question of state.questions) {
			if (question.type !== "single") {
				continue;
			}
			const answer = state.answers[question.id];
			const count =
				(answer?.selected.length ?? 0) +
				Number(Boolean(answer?.customSelected && answer.customText?.trim()));
			assert(count <= 1);
			assert((serialized.answers[question.id]?.values.length ?? 0) <= 1);
		}
	}
}

test("single-select never holds more than one committed answer after any action", () => {
	fc.assert(
		fc.property(questionTypes, actions, (types, sequence) => {
			assertSingleSelectCardinality(form(types), sequence);

			// Exercise the destructive path on every run, even when the random suffix skips it.
			const setup: AskAction[] = [
				{ type: "NUMBER_SHORTCUT", digit: 1 },
				{ type: "NUMBER_SHORTCUT", digit: 2 },
			];
			const multi = setup.reduce(
				reduceAskState,
				form(["multi", types[1], types[2]])
			);
			assertSingleSelectCardinality(multi, [
				{ type: "CHANGE_QUESTION_TYPE", confirmed: true },
				...sequence.slice(1),
			]);
		}),
		{ numRuns: NUM_RUNS }
	);
});

test("switching question type never reselects an unchecked custom draft", () => {
	fc.assert(
		fc.property(
			questionTypes,
			actions,
			fc.string({ maxLength: 24 }),
			(types, sequence, draft) => {
				let state = form(["multi", types[1], types[2]]);
				const prefix: AskAction[] = [
					{ type: "OPEN_INPUT", questionId: "first" },
					{ type: "SAVE_INPUT", value: `draft ${draft}`, submit: true },
					{ type: "NUMBER_SHORTCUT", digit: 4 },
					{ type: "NUMBER_SHORTCUT", digit: 1 },
					{ type: "NUMBER_SHORTCUT", digit: 2 },
				];
				state = prefix.reduce(reduceAskState, state);
				assert.equal(state.answers.first.customSelected, undefined);
				assert.equal(state.answers.first.selected.length, 2);

				for (const next of [
					{ type: "CHANGE_QUESTION_TYPE", confirmed: true } as const,
					...sequence,
				]) {
					const before = state;
					state = reduceAskState(state, next);
					if (next.type !== "CHANGE_QUESTION_TYPE") {
						continue;
					}
					for (const question of state.questions) {
						if (!before.answers[question.id]?.customSelected) {
							assert.notEqual(state.answers[question.id]?.customSelected, true);
						}
					}
				}
			}
		),
		{ numRuns: NUM_RUNS }
	);
});

test("elaboration and continuation agree, and both texts include every preserved answer", () => {
	fc.assert(
		fc.property(questionTypes, actions, text, (types, sequence, note) => {
			let state = sequence.reduce(reduceAskState, form(types));
			// Ensure each run exercises preservation alongside the generated answers and notes.
			const finalActions: AskAction[] = [
				{ type: "OPEN_INPUT", questionId: "first" },
				{ type: "SAVE_INPUT", value: "Always preserve this", submit: false },
				{ type: "OPEN_QUESTION_NOTE", questionId: "first" },
				{ type: "SAVE_NOTE", value: "" },
				{ type: "OPEN_OPTION_NOTE", questionId: "second", optionValue: "a" },
				{ type: "SAVE_NOTE", value: note },
			];
			state = finalActions.reduce(reduceAskState, state);
			state = {
				...state,
				cancelled: false,
				answers: {
					...state.answers,
					first: { ...state.answers.first, optionNotes: { a: "", b: " \t" } },
				},
				activeTabIndex: state.questions.length,
				activeSubmitActionIndex: 1,
				view: { kind: "submit" },
			};
			const result = toAskResult(reduceAskState(state, { type: "CONFIRM" }));
			const { continuation, elaboration } = result;
			assert(continuation && elaboration);
			const summary = summarizeResult(result).split("\n");
			const transcript = renderResultText(result).split("\n");

			for (const question of state.questions) {
				const { id, prompt, options } = question;
				const answer = state.answers[id];
				const needsClarification = Boolean(
					answer?.note?.trim() ||
						options.some(({ value }) => answer?.optionNotes?.[value]?.trim())
				);
				const items: AskElaborationItem[] = elaboration.items.filter(
					(item) => item.question.id === id
				);
				const committed =
					answer?.selected.length ||
					(answer?.customSelected && answer.customText?.trim());
				const answerStatus = committed ? "answered" : "unanswered";
				assert.equal(items.length > 0, needsClarification);
				assert.equal(
					continuation.questionStates[id].status,
					needsClarification ? "needs_clarification" : answerStatus
				);
				assert.equal(
					continuation.affectedQuestionIds.includes(id),
					needsClarification
				);

				if (needsClarification || !committed) {
					assert.equal(continuation.preservedAnswers[id], undefined);
					continue;
				}

				const preserved: AskResultAnswer = continuation.preservedAnswers[id];
				assert.deepEqual(preserved, result.answers[id]);
				const custom = answer?.customSelected ? answer.customText : undefined;
				const values = [
					...(answer?.selected.map((option) => option.value) ?? []),
					...(custom ? [custom] : []),
				];
				const labels = [
					...(answer?.selected.map((option) => option.label) ?? []),
					...(custom ? [custom] : []),
				];
				assert.deepEqual(preserved.values, values);
				assert.deepEqual(preserved.labels, labels);
				assert.deepEqual(
					preserved.indices,
					answer?.selected.map((option) => option.index)
				);
				assert.equal(preserved.customText, custom);
				const customPart = custom
					? `, custom text ${JSON.stringify(custom)}`
					: "";
				const line = `Preserved answer for ${JSON.stringify(prompt)} (question ${JSON.stringify(id)}): values ${JSON.stringify(values)}, labels ${JSON.stringify(labels)}${customPart}`;
				assert(summary.includes(line));
				assert(transcript.includes(line));
			}
		}),
		{ numRuns: NUM_RUNS }
	);
});
