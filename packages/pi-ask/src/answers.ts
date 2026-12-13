import type {
	AskDisplayOption,
	AskResultAnswer,
	AskSelectedOption,
	AskStateAnswer,
} from "./types.ts";

export interface ExtraOptionNote {
	label: string;
	note: string;
}

export function getOwnAnswer<T>(
	answers: Record<string, T>,
	questionId: string
): T | undefined {
	return Object.hasOwn(answers, questionId) ? answers[questionId] : undefined;
}

export function emptyAnswer(): AskStateAnswer {
	return { selected: [] };
}

export function cloneResultAnswer(answer: AskResultAnswer): AskResultAnswer {
	return {
		values: [...answer.values],
		labels: [...answer.labels],
		indices: [...answer.indices],
		customText: answer.customText,
		note: answer.note,
		optionNotes: answer.optionNotes ? { ...answer.optionNotes } : undefined,
	};
}

export function toggleSelection(
	answer: AskStateAnswer,
	option: AskDisplayOption,
	index: number
): AskStateAnswer {
	const selected = isOptionSelected(answer, option.value)
		? answer.selected.filter((selection) => selection.value !== option.value)
		: [...answer.selected, selectOption(option, index)];
	return { ...answer, selected };
}

export function setSingleSelection(
	answer: AskStateAnswer,
	option: AskDisplayOption,
	index: number
): AskStateAnswer {
	return {
		note: answer.note,
		optionNotes: answer.optionNotes,
		selected: [selectOption(option, index)],
	};
}

function selectOption(
	option: AskDisplayOption,
	index: number
): AskSelectedOption {
	return { value: option.value, label: option.label, index: index + 1 };
}

export function saveCustomText(
	answer: AskStateAnswer,
	rawValue: string,
	mode: "single" | "multi"
): AskStateAnswer {
	const hasText = Boolean(rawValue.trim());
	return {
		...answer,
		selected: mode === "single" ? [] : answer.selected,
		customSelected: hasText || undefined,
		customText: hasText ? rawValue : undefined,
	};
}

export function setCustomSelected(
	answer: AskStateAnswer,
	selected: boolean
): AskStateAnswer {
	return { ...answer, customSelected: selected || undefined };
}

export function saveQuestionNote(
	answer: AskStateAnswer,
	rawValue: string
): AskStateAnswer {
	return { ...answer, note: rawValue.trim() ? rawValue : undefined };
}

export function saveOptionNote(
	answer: AskStateAnswer,
	optionValue: string,
	rawValue: string
): AskStateAnswer {
	const optionNotes = { ...answer.optionNotes, [optionValue]: rawValue };
	if (!rawValue.trim()) {
		delete optionNotes[optionValue];
	}
	return {
		...answer,
		optionNotes: Object.keys(optionNotes).length > 0 ? optionNotes : undefined,
	};
}

export function isAnswerEmpty(answer: AskStateAnswer): boolean {
	return (
		answer.selected.length === 0 &&
		!answer.customText &&
		!hasAnswerNotes(answer)
	);
}

export function isAnswerAnswered(answer?: AskStateAnswer): boolean {
	if (!answer) {
		return false;
	}
	return (
		answer.selected.length > 0 ||
		!!(answer.customSelected && answer.customText?.trim())
	);
}

export function hasAnswerNotes(answer?: AskStateAnswer): boolean {
	return Boolean(
		answer?.note?.trim() ||
			Object.values(answer?.optionNotes ?? {}).some((note) => note.trim())
	);
}

export function isResultAnswerEmpty(answer: AskResultAnswer): boolean {
	return (
		answer.values.length === 0 &&
		answer.labels.length === 0 &&
		answer.indices.length === 0 &&
		!answer.customText &&
		!answer.note &&
		(!answer.optionNotes || Object.keys(answer.optionNotes).length === 0)
	);
}

export function isResultAnswerCommitted(answer: AskResultAnswer): boolean {
	return (
		answer.values.length > 0 ||
		answer.labels.length > 0 ||
		answer.indices.length > 0 ||
		!!answer.customText
	);
}

export function isCustomOnlyAnswer(answer: AskResultAnswer): boolean {
	return answer.indices.length === 0 && !!answer.customText;
}

export function isOptionSelected(
	answer: AskStateAnswer | undefined,
	optionValue: string
): boolean {
	return !!answer?.selected.some(
		(selection) => selection.value === optionValue
	);
}

export function serializeAnswer(answer: AskStateAnswer): AskResultAnswer {
	const selectedCustomText = answer.customSelected
		? answer.customText
		: undefined;
	const values = [
		...answer.selected.map((selection) => selection.value),
		...(selectedCustomText ? [selectedCustomText] : []),
	];
	const labels = [
		...answer.selected.map((selection) => selection.label),
		...(selectedCustomText ? [selectedCustomText] : []),
	];
	const indices = answer.selected.map((selection) => selection.index);
	const selectedNotes = answer.optionNotes
		? Object.fromEntries(
				answer.selected
					.map((selection) => [
						selection.value,
						answer.optionNotes?.[selection.value],
					])
					.filter((entry): entry is [string, string] => !!entry[1]?.trim())
			)
		: undefined;

	return {
		values,
		labels,
		indices,
		customText: selectedCustomText,
		note: answer.note?.trim() ? answer.note : undefined,
		optionNotes:
			selectedNotes && Object.keys(selectedNotes).length > 0
				? selectedNotes
				: undefined,
	};
}

export function getExtraOptionNotes(args: {
	answer: AskStateAnswer;
	questionOptions: Array<{ value: string; label: string }>;
	selectedValues?: Iterable<string>;
}): ExtraOptionNote[] {
	const selectedValues = new Set(args.selectedValues ?? []);
	return Object.entries(args.answer.optionNotes ?? {})
		.filter(([value, note]) => !selectedValues.has(value) && note.trim())
		.map(([value, note]) => {
			const option = args.questionOptions.find(
				(candidate) => candidate.value === value
			);
			return option ? { label: option.label, note } : undefined;
		})
		.filter((entry): entry is ExtraOptionNote => Boolean(entry));
}
