import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import { isCustomOnlyAnswer } from "../answers.ts";
import { SUBMIT_CHOICES } from "../constants/text.ts";
import { UI_DIMENSIONS, UI_TEXT } from "../constants/ui.ts";
import {
	type ReviewAnswer,
	shouldRenderAnswersIndividually,
	toReviewAnswer,
} from "../result.ts";
import { getAnswer } from "../state.ts";
import type { AskState } from "../types.ts";
import {
	mergeColumns,
	pushSavedNote,
	pushWrappedText,
} from "./render-helpers.ts";

type Theme = ExtensionContext["ui"]["theme"];
const ACTION_WIDTH = Math.max(
	...SUBMIT_CHOICES.map((label, index) =>
		visibleWidth(`❯ ${index + 1}. ${label}`)
	)
);

export function renderSubmitScreen(
	lines: string[],
	state: AskState,
	theme: Theme,
	width: number,
	reviewShortcutHint?: string
) {
	const reviewWidth = width - ACTION_WIDTH - 2;
	if (
		width >= UI_DIMENSIONS.submitWideMinWidth &&
		reviewWidth >= UI_DIMENSIONS.submitMinReviewWidth
	) {
		lines.push(
			...mergeColumns(
				renderSubmitActions(state, theme, ACTION_WIDTH),
				renderSubmitReviewLines(state, theme, reviewWidth),
				ACTION_WIDTH,
				width
			)
		);
	} else {
		lines.push(
			...renderSubmitReviewLines(state, theme, width),
			"",
			...renderSubmitActions(state, theme, width)
		);
	}
	appendReviewShortcutHint(lines, reviewShortcutHint, theme, width);
}

function renderSubmitReviewLines(
	state: AskState,
	theme: Theme,
	width: number
): string[] {
	const lines: string[] = [];
	pushWrappedText(lines, UI_TEXT.reviewTitle, width, theme, "accent", " ", " ");
	lines.push("");
	for (const [index, question] of state.questions.entries()) {
		if (index > 0) {
			lines.push("");
		}
		pushWrappedText(lines, question.label, width, theme, "text", " ", " ");
		const answer = toReviewAnswer(
			question,
			getAnswer(state, question.id),
			state.activeSubmitActionIndex === 1
		);
		if (answer) {
			renderReviewAnswer(lines, answer, theme, width);
		} else {
			lines.push(
				truncateToWidth(`   ${theme.fg("dim", UI_TEXT.unanswered)}`, width)
			);
		}
	}
	return lines;
}

function renderReviewAnswer(
	lines: string[],
	answer: ReviewAnswer,
	theme: Theme,
	width: number
) {
	const noteStyle = { lines, width, theme, indent: "     " };
	if (answer.note) {
		pushSavedNote({ ...noteStyle, note: answer.note });
	}
	if (shouldRenderAnswersIndividually(answer)) {
		for (const [index, label] of answer.labels.entries()) {
			pushWrappedText(
				lines,
				`→ ${label}`,
				width,
				theme,
				"success",
				"   ",
				"     "
			);
			const note = answer.optionNotes?.[answer.values[index] ?? label];
			if (note) {
				pushSavedNote({ ...noteStyle, note });
			}
		}
	} else {
		renderJoinedAnswer(lines, answer, theme, width);
	}
	for (const note of answer.extraOptionNotes ?? []) {
		pushSavedNote({ ...noteStyle, ...note });
	}
}

function renderJoinedAnswer(
	lines: string[],
	answer: ReviewAnswer,
	theme: Theme,
	width: number
) {
	if (answer.labels.length) {
		const color = isCustomOnlyAnswer(answer) ? "text" : "success";
		pushWrappedText(
			lines,
			`→ ${answer.labels.join(", ")}`,
			width,
			theme,
			color,
			"   ",
			"     "
		);
	}
}

function renderSubmitActions(
	state: AskState,
	theme: Theme,
	width: number
): string[] {
	const lines: string[] = [];
	for (const [index, label] of SUBMIT_CHOICES.entries()) {
		const selected = index === state.activeSubmitActionIndex;
		const prefix = selected ? "❯ " : "  ";
		pushWrappedText(
			lines,
			`${index + 1}. ${label}`,
			width,
			theme,
			selected ? "accent" : "text",
			prefix,
			prefix
		);
	}
	return lines;
}

function appendReviewShortcutHint(
	lines: string[],
	hint: string | undefined,
	theme: Theme,
	width: number
) {
	if (!hint) {
		return;
	}
	lines.push("");
	pushWrappedText(lines, hint, width, theme, "dim", " ", " ");
}
