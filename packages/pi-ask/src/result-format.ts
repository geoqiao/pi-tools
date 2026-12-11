import { isCustomOnlyAnswer } from "./answers.ts";
import { ELABORATED_SUMMARY } from "./constants/text.ts";
import type { AskResult } from "./types.ts";

export function formatResultLines(
	result: AskResult,
	{ mode }: { mode: "summary" | "render" }
): string[] {
	const lines: string[] = [];
	const summary = mode === "summary";
	let hasPresentationOverride = false;
	for (const { id, label, type, presentedType } of result.questions) {
		const answer = Object.hasOwn(result.answers, id)
			? result.answers[id]
			: undefined;
		lines.push(formatAnswer(label, answer, summary));
		if (answer) {
			hasPresentationOverride ||= Boolean(
				presentedType && presentedType !== type
			);
			lines.push(...formatNotes(label, answer, summary));
		}
	}
	if (hasPresentationOverride) {
		const notice =
			"Note: Some questions were presented as multi-select by user preference.";
		lines.push(summary ? notice : `  ${notice}`);
	}
	return lines;
}

function formatAnswer(
	label: string,
	answer: AskResult["answers"][string] | undefined,
	summary: boolean
): string {
	const text = answer?.labels.join(", ");
	if (!(answer && text)) {
		return `${summary ? "" : "? "}${label}: (no answer)`;
	}
	if (summary) {
		return `${label}: ${text}`;
	}
	const wrote = isCustomOnlyAnswer(answer) ? "(wrote) " : "";
	return `✓ ${label}: ${wrote}${text}`;
}

function formatNotes(
	label: string,
	answer: AskResult["answers"][string],
	summary: boolean
): string[] {
	const lines: string[] = [];
	if (answer.note) {
		lines.push(
			summary ? `${label} note: ${answer.note}` : `  note: ${answer.note}`
		);
	}
	for (const [index, value] of answer.values.entries()) {
		const note = answer.optionNotes?.[value];
		if (typeof note === "string" && note) {
			const optionLabel = answer.labels[index] ?? value;
			lines.push(
				summary
					? `${label} / ${optionLabel} note: ${note}`
					: `  ${optionLabel} note: ${note}`
			);
		}
	}
	return lines;
}

export function formatElaborationLines(
	result: AskResult,
	options: { mode: "summary" | "render" }
): string[] {
	const { elaboration } = result;
	const items = elaboration?.items ?? [];
	const lines = items.map((item) => {
		const answerContext = formatElaborationAnswerContext(item.answer);
		const option =
			"option" in item ? ` option ${quote(item.option.label)}` : "";
		return `User asked to elaborate on question ${quote(item.question.prompt)}${option}${answerContext} with note ${quote(item.note)}`;
	});

	const preserved = formatPreservedAnswerLines(result);
	if (elaboration && lines.length > 0) {
		return options.mode === "summary"
			? [
					"Explain the requested clarification in visible assistant text before any follow-up question.",
					elaboration.instruction,
					...lines,
					...preserved,
				]
			: [...lines, ...preserved];
	}

	const answerLines = result.questions
		.map((question) => {
			const answer = result.answers[question.id];
			return answer?.labels.length
				? `User asked to elaborate on question ${quote(question.prompt)} after current answer ${quote(answer.labels.join(", "))}`
				: undefined;
		})
		.filter((line): line is string => Boolean(line));

	return answerLines.length > 0
		? [...answerLines, ...preserved]
		: [ELABORATED_SUMMARY];
}

function formatPreservedAnswerLines(result: AskResult): string[] {
	const preservedAnswers = result.continuation?.preservedAnswers ?? {};
	return Object.entries(preservedAnswers).map(([id, answer]) => {
		const question = result.questions.find((entry) => entry.id === id);
		const customText = answer.customText
			? `, custom text ${quote(answer.customText)}`
			: "";
		return `Preserved answer for ${quote(question?.prompt ?? id)} (question ${quote(id)}): values ${JSON.stringify(answer.values)}, labels ${JSON.stringify(answer.labels)}${customText}`;
	});
}

function formatElaborationAnswerContext(
	answer: AskResult["answers"][string] | undefined
): string {
	const labels = answer?.labels ?? [];
	if (labels.length === 0) {
		return "";
	}
	return ` after current answer ${quote(labels.join(", "))}`;
}

function quote(value: string): string {
	return JSON.stringify(value);
}
