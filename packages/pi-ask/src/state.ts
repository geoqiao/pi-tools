import {
	emptyAnswer,
	getOwnAnswer,
	isAnswerAnswered,
	isAnswerEmpty,
	isOptionSelected,
	saveCustomText,
	saveOptionNote,
	saveQuestionNote,
	setCustomSelected,
	setSingleSelection,
	toggleSelection,
} from "./answers.ts";
import { OTHER_OPTION_LABEL, OTHER_OPTION_VALUE } from "./constants/text.ts";
import { clamp } from "./math.ts";
import { normalizeQuestions, type ValidationOptions } from "./normalize.ts";
import type {
	AskAction,
	AskDisplayOption,
	AskParams,
	AskQuestion,
	AskQuestionType,
	AskState,
	AskStateAnswer,
} from "./types.ts";

const SUBMIT_ACTION_COUNT = 3;

export function createInitialState(
	params: AskParams,
	options: ValidationOptions = {}
): AskState {
	return {
		title: params.title?.trim() || undefined,
		questions: normalizeQuestions(params, options),
		activeTabIndex: 0,
		activeOptionIndex: 0,
		activeSubmitActionIndex: 0,
		view: { kind: "navigate" },
		answers: {},
		completed: false,
		cancelled: false,
		mode: "submit",
	};
}

export function moveTab(state: AskState, delta: number): AskState {
	const normalizedDelta = delta < 0 ? -1 : 1;
	const totalTabs = state.questions.length + 1;
	const activeTabIndex =
		(state.activeTabIndex + normalizedDelta + totalTabs) % totalTabs;
	return {
		...state,
		activeTabIndex,
		activeOptionIndex: 0,
		activeSubmitActionIndex: 0,
		view:
			activeTabIndex >= state.questions.length
				? { kind: "submit" }
				: { kind: "navigate" },
	};
}

export function moveOption(state: AskState, delta: number): AskState {
	const normalizedDelta = delta < 0 ? -1 : 1;
	if (isSubmitTab(state)) {
		return {
			...state,
			activeSubmitActionIndex: clamp(
				state.activeSubmitActionIndex + normalizedDelta,
				0,
				SUBMIT_ACTION_COUNT - 1
			),
		};
	}

	const options = getRenderableOptions(getCurrentQuestion(state));
	return {
		...state,
		activeOptionIndex: clamp(
			state.activeOptionIndex + normalizedDelta,
			0,
			Math.max(0, options.length - 1)
		),
	};
}

export function cancelFlow(state: AskState): AskState {
	if (isEditingView(state)) {
		return exitEditingView(state);
	}
	return {
		...state,
		cancelled: true,
		completed: true,
	};
}

export function dismissFlow(state: AskState): AskState {
	const nextState = isEditingView(state) ? exitEditingView(state) : state;
	return { ...nextState, cancelled: true, completed: true };
}

export function reduceAskState(state: AskState, action: AskAction): AskState {
	switch (action.type) {
		case "MOVE_TAB":
			return moveTab(state, action.delta);
		case "MOVE_OPTION":
			return moveOption(state, action.delta);
		case "OPEN_INPUT":
			return enterInputMode(state, action.questionId);
		case "OPEN_QUESTION_NOTE":
			return enterQuestionNoteMode(state, action.questionId);
		case "OPEN_OPTION_NOTE":
			return enterOptionNoteMode(state, action.questionId, action.optionValue);
		case "CHANGE_QUESTION_TYPE":
			return cycleCurrentQuestionType(state, { confirmed: action.confirmed })
				.state;
		case "CONFIRM":
			return confirmCurrentSelection(state);
		case "TOGGLE_MULTI":
			return toggleCurrentMultiOption(state);
		case "NUMBER_SHORTCUT":
			return applyNumberShortcut(state, action.digit);
		case "SAVE_INPUT":
			return saveCustomAnswer(state, action.value, action.submit ?? false);
		case "SAVE_NOTE":
			return saveNote(state, action.value);
		case "CANCEL":
			return cancelFlow(state);
		default:
			return state;
	}
}

export function enterInputMode(state: AskState, questionId: string): AskState {
	return { ...state, view: { kind: "input", questionId } };
}

export function enterQuestionNoteMode(
	state: AskState,
	questionId: string
): AskState {
	return { ...state, view: { kind: "note", questionId } };
}

export function enterOptionNoteMode(
	state: AskState,
	questionId: string,
	optionValue: string
): AskState {
	return { ...state, view: { kind: "note", questionId, optionValue } };
}

export function toggleCurrentMultiOption(state: AskState): AskState {
	return activateCurrentOption(state, "toggle");
}

export function confirmCurrentSelection(state: AskState): AskState {
	if (isSubmitTab(state)) {
		return completeSubmitAction(state);
	}
	return activateCurrentOption(state, "confirm");
}

export function applyNumberShortcut(state: AskState, digit: number): AskState {
	if (digit <= 0) {
		return state;
	}

	if (isSubmitTab(state)) {
		if (digit > SUBMIT_ACTION_COUNT) {
			return state;
		}
		return confirmCurrentSelection({
			...state,
			activeSubmitActionIndex: digit - 1,
		});
	}

	const question = getCurrentQuestion(state);
	const index = digit - 1;
	const option = question ? getRenderableOptions(question)[index] : undefined;
	if (!(question && option)) {
		return state;
	}

	return activateCurrentOption({ ...state, activeOptionIndex: index }, "digit");
}

export function submitCustomAnswer(
	state: AskState,
	rawValue: string
): AskState {
	return saveCustomAnswer(state, rawValue, true);
}

function completeSubmitAction(state: AskState): AskState {
	if (state.activeSubmitActionIndex === 2) {
		return { ...state, cancelled: true, completed: true };
	}
	if (state.activeSubmitActionIndex === 1) {
		return { ...state, mode: "elaborate", completed: true };
	}
	return { ...state, mode: "submit", completed: true };
}

function activateCurrentOption(
	state: AskState,
	trigger: "toggle" | "confirm" | "digit"
): AskState {
	const question = getCurrentQuestion(state);
	const option = getCurrentOption(state);
	if (!(question && option)) {
		return state;
	}
	if (option.isCustomOption) {
		return activateCustomOption(state, question.id, question.type, trigger);
	}
	if (question.type === "multi") {
		if (trigger === "confirm") {
			return advanceToNextTab(state);
		}
		return updateAnswer(state, question.id, (answer) =>
			toggleSelection(answer, option, state.activeOptionIndex)
		);
	}

	const index = state.activeOptionIndex;
	const next = updateAnswer(state, question.id, (answer) =>
		trigger === "toggle" && isOptionSelected(answer, option.value)
			? { ...answer, selected: [] }
			: setSingleSelection(answer, option, index)
	);
	return trigger === "toggle" ? next : advanceToNextTab(next);
}

function activateCustomOption(
	state: AskState,
	questionId: string,
	questionType: AskState["questions"][number]["type"],
	trigger: "toggle" | "confirm" | "digit"
): AskState {
	if (questionType === "multi" && trigger !== "confirm") {
		const answer = getAnswer(state, questionId);
		if (answer?.customText?.trim()) {
			return updateAnswer(state, questionId, (currentAnswer) =>
				setCustomSelected(currentAnswer, !answer.customSelected)
			);
		}
	}
	return enterInputMode(state, questionId);
}

export function saveCustomAnswer(
	state: AskState,
	rawValue: string,
	submit = false
): AskState {
	if (state.view.kind !== "input") {
		return state;
	}

	const question = getQuestionById(state, state.view.questionId);
	if (!question) {
		return exitEditingView(state);
	}

	const nextState = updateAnswer(
		exitEditingView(state),
		question.id,
		(answer) =>
			saveCustomText(
				answer,
				rawValue,
				question.type === "multi" ? "multi" : "single"
			)
	);
	if (
		question.type === "multi" ||
		!(submit && isQuestionAnswered(nextState, question.id))
	) {
		return nextState;
	}
	return advanceToNextTab(nextState);
}

export function saveNote(state: AskState, rawValue: string): AskState {
	if (state.view.kind !== "note") {
		return exitEditingView(state);
	}

	const { questionId, optionValue } = state.view;
	return updateAnswer(exitEditingView(state), questionId, (answer) =>
		optionValue
			? saveOptionNote(answer, optionValue, rawValue)
			: saveQuestionNote(answer, rawValue)
	);
}

function exitEditingView(state: AskState): AskState {
	return {
		...state,
		view: isSubmitTab(state) ? { kind: "submit" } : { kind: "navigate" },
	};
}

function advanceToNextTab(state: AskState): AskState {
	return isSubmitTab(state) ? state : moveTab(state, 1);
}

export function updateAnswer(
	state: AskState,
	questionId: string,
	mutate: (answer: AskStateAnswer) => AskStateAnswer
): AskState {
	const existing = getAnswer(state, questionId) ?? emptyAnswer();
	const nextAnswer = mutate(existing);
	const answers = { ...state.answers, [questionId]: nextAnswer };
	if (isAnswerEmpty(nextAnswer)) {
		delete answers[questionId];
	}
	return {
		...state,
		answers,
	};
}

export interface QuestionTypeChangeResult {
	needsConfirmation: boolean;
	notice?: string;
	state: AskState;
}

export function cycleCurrentQuestionType(
	state: AskState,
	options: { confirmed?: boolean } = {}
): QuestionTypeChangeResult {
	const question = getCurrentQuestion(state);
	if (!question) {
		return { needsConfirmation: false, state };
	}
	const nextType = getNextQuestionType(question);
	const answer = getAnswer(state, question.id);
	const requiresConfirmation =
		nextType !== "multi" && countCommittedAnswers(answer) > 1;
	if (requiresConfirmation && !options.confirmed) {
		return {
			needsConfirmation: true,
			notice: `Switching to ${nextType === "preview" ? "single-answer preview" : "single-select"} will clear selected options for this question. Press the type key again to confirm.`,
			state,
		};
	}

	return {
		needsConfirmation: false,
		notice: `Question type changed from ${question.type} to ${nextType}.`,
		state: setQuestionType(state, question, nextType, requiresConfirmation),
	};
}

function getNextQuestionType({
	requestedType,
	type,
}: AskQuestion): AskQuestionType {
	if ((requestedType ?? type) === "preview") {
		return type === "preview" ? "multi" : "preview";
	}
	return type === "multi" ? "single" : "multi";
}

function countCommittedAnswers(answer: AskStateAnswer | undefined): number {
	const selected = answer?.selected.length ?? 0;
	return (
		selected +
		Number(Boolean(answer?.customSelected && answer.customText?.trim()))
	);
}

function setQuestionType(
	state: AskState,
	question: AskQuestion,
	type: AskQuestionType,
	clearSelectedOptions: boolean
): AskState {
	const requestedType = question.requestedType ?? question.type;
	const questions = [...state.questions];
	questions[state.activeTabIndex] = {
		...question,
		type,
		requestedType,
		presentedType: type === requestedType ? undefined : type,
	};
	const next = { ...state, questions };
	if (!clearSelectedOptions) {
		return next;
	}
	return updateAnswer(next, question.id, (answer) => ({
		...answer,
		customSelected:
			answer.customSelected && answer.customText?.trim() ? true : undefined,
		selected: [],
	}));
}

export function getEditorDraft(state: AskState): string {
	if (state.view.kind === "input") {
		return getAnswer(state, state.view.questionId)?.customText ?? "";
	}
	if (state.view.kind === "note") {
		const { questionId, optionValue } = state.view;
		const note = optionValue
			? getOptionNote(state, questionId, optionValue)
			: getQuestionNote(state, questionId);
		return note ?? "";
	}
	return "";
}

export function saveEditorDraft(
	state: AskState,
	text: string,
	submit = false
): AskState {
	if (state.view.kind === "input") {
		return saveCustomAnswer(state, text, submit);
	}
	return state.view.kind === "note" ? saveNote(state, text) : state;
}

export function submitEditorDraft(state: AskState, text: string): AskState {
	return saveEditorDraft(state, text, true);
}

export function syncStateToSelection(state: AskState): AskState {
	if (isEditingView(state) || isSubmitTab(state)) {
		return state;
	}

	const question = getCurrentQuestion(state);
	const option = getCurrentOption(state);
	if (!(question && option?.isCustomOption)) {
		return state;
	}

	if (getAnswer(state, question.id)?.customText?.trim()) {
		return state;
	}

	return enterInputMode(state, question.id);
}

export function isEditingView(state: AskState): boolean {
	return state.view.kind === "input" || state.view.kind === "note";
}

const CUSTOM_OPTION: AskDisplayOption = {
	value: OTHER_OPTION_VALUE,
	label: OTHER_OPTION_LABEL,
	isCustomOption: true,
};

export function getCurrentQuestion(state: AskState): AskQuestion | undefined {
	return state.questions[state.activeTabIndex];
}

export function getQuestionById(
	state: AskState,
	questionId: string
): AskQuestion | undefined {
	return state.questions.find((question) => question.id === questionId);
}

export function isSubmitTab(state: AskState): boolean {
	return state.activeTabIndex >= state.questions.length;
}

export function getRenderableOptions(
	question?: AskQuestion
): AskDisplayOption[] {
	if (!question) {
		return [];
	}
	const [freeformOption] = question.options;
	if (question.options.length === 1 && freeformOption?.freeform) {
		return [
			{
				...freeformOption,
				label: "Type your answer:",
				isCustomOption: true,
				isFreeformOnlyOption: true,
			},
		];
	}
	return [...question.options, CUSTOM_OPTION];
}

export function getCurrentOption(
	state: AskState
): AskDisplayOption | undefined {
	return getRenderableOptions(getCurrentQuestion(state))[
		state.activeOptionIndex
	];
}

export function getQuestionOptionByValue(
	question: AskQuestion,
	optionValue: string
) {
	return question.options.find((option) => option.value === optionValue);
}

export function getAnswer(
	state: AskState,
	questionId: string
): AskStateAnswer | undefined {
	return getOwnAnswer(state.answers, questionId);
}

export function getQuestionNote(
	state: AskState,
	questionId: string
): string | undefined {
	return getAnswer(state, questionId)?.note;
}

export function getOptionNote(
	state: AskState,
	questionId: string,
	optionValue: string
): string | undefined {
	return getAnswer(state, questionId)?.optionNotes?.[optionValue];
}

export function isQuestionAnswered(
	state: AskState,
	questionId: string
): boolean {
	return isAnswerAnswered(getAnswer(state, questionId));
}

export function isQuestionNoteOpen(
	state: AskState,
	questionId: string
): boolean {
	return isOptionNoteOpen(state, questionId);
}

export function isOptionNoteOpen(
	state: AskState,
	questionId: string,
	optionValue?: string
): boolean {
	return (
		state.view.kind === "note" &&
		state.view.questionId === questionId &&
		state.view.optionValue === optionValue
	);
}

export function isInputOpenForQuestion(
	state: AskState,
	questionId: string
): boolean {
	return state.view.kind === "input" && state.view.questionId === questionId;
}
