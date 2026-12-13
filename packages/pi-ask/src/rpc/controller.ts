import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { emptyAnswer, saveCustomText, setSingleSelection } from "../answers.ts";
import { toAskResult } from "../result.ts";
import { getAnswer, updateAnswer } from "../state.ts";
import type {
	AskDisplayOption,
	AskQuestion,
	AskResult,
	AskState,
} from "../types.ts";

type RpcUi = Pick<ExtensionContext["ui"], "input" | "select">;
const TYPE_SOMETHING_LABEL = "Type something…";
const EMPTY_ANSWER = emptyAnswer();

export async function runRpcAskFlow(
	{ ui }: { ui: RpcUi },
	initialState: AskState,
	{ signal }: { signal?: AbortSignal } = {}
): Promise<AskResult> {
	let state = initialState;
	for (const [index, question] of state.questions.entries()) {
		if (signal?.aborted) {
			break;
		}
		const answer = await askQuestion(ui, state, question, index, signal);
		if (signal?.aborted || answer === null) {
			return toAskResult({ ...state, cancelled: true });
		}
		state = updateAnswer(state, question.id, () => answer);
	}
	return toAskResult({
		...state,
		cancelled: signal?.aborted || state.cancelled,
	});
}

async function askQuestion(
	ui: RpcUi,
	state: AskState,
	question: AskQuestion,
	index: number,
	signal?: AbortSignal
) {
	const options = question.options.flatMap((option, optionIndex) =>
		option.freeform
			? []
			: [{ option, optionIndex, label: formatOption(option, optionIndex) }]
	);
	const title = formatTitle(state, question, index);
	const selected = await ui.select(
		title,
		[...options.map(({ label }) => label), TYPE_SOMETHING_LABEL],
		{ signal }
	);
	if (signal?.aborted) {
		return null;
	}
	if (selected === undefined) {
		return EMPTY_ANSWER;
	}
	const existing = getAnswer(state, question.id) ?? EMPTY_ANSWER;
	if (selected === TYPE_SOMETHING_LABEL) {
		const placeholder =
			question.type === "multi"
				? "Enter one or more answers"
				: "Enter your answer";
		const value = await ui.input(
			`${title} — ${TYPE_SOMETHING_LABEL}`,
			placeholder,
			{ signal }
		);
		return value === undefined
			? EMPTY_ANSWER
			: saveCustomText(existing, value, "single");
	}
	const choice = options.find(({ label }) => label === selected);
	return choice
		? setSingleSelection(existing, choice.option, choice.optionIndex)
		: null;
}

function formatTitle(
	state: AskState,
	question: AskQuestion,
	questionIndex: number
): string {
	const progress = `[${questionIndex + 1}/${state.questions.length}]`;
	const flowTitle = state.title ? `${compactText(state.title)} — ` : "";
	return `${progress} ${flowTitle}${compactText(question.label)}: ${compactText(question.prompt)}`;
}

function formatOption(option: AskDisplayOption, optionIndex: number): string {
	const recommendation = option.recommended ? " (recommended)" : "";
	const description = option.description
		? ` — ${compactText(option.description)}`
		: "";
	const preview = option.preview
		? ` — Preview: ${compactText(option.preview)}`
		: "";
	return `${optionIndex + 1}. ${compactText(option.label)}${recommendation}${description}${preview}`;
}

function compactText(value: string): string {
	return value.replace(/\s+/g, " ").trim();
}
