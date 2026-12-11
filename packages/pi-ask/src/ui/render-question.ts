import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import {
	type Editor,
	truncateToWidth,
	visibleWidth,
	wrapTextWithAnsi,
} from "@earendil-works/pi-tui";
import { isOptionSelected } from "../answers.ts";
import { UI_DIMENSIONS, UI_TEXT } from "../constants/ui.ts";
import {
	getAnswer,
	getOptionNote,
	getQuestionNote,
	isInputOpenForQuestion,
	isOptionNoteOpen,
	isQuestionNoteOpen,
} from "../state.ts";
import type { AskDisplayOption, AskQuestion, AskState } from "../types.ts";
import {
	measurePreviewLeftWidth,
	mergeColumns,
	pushSavedNote,
	pushWrappedText,
	renderEditorBlock,
	renderPreviewPaneContent,
} from "./render-helpers.ts";

type Theme = ExtensionContext["ui"]["theme"];

interface QuestionRenderContext {
	editor: Editor;
	lines: string[];
	options: AskDisplayOption[];
	question: AskQuestion;
	state: AskState;
	theme: Theme;
	width: number;
}

export function renderQuestionScreen(context: QuestionRenderContext) {
	const { lines, question, theme, width } = context;
	pushWrappedText(lines, question.prompt, width, theme, "text", " ", " ");
	renderQuestionNote(context);
	lines.push("");

	if (question.type === "preview") {
		renderPreviewQuestion(context);
		return;
	}
	for (const [index, option] of context.options.entries()) {
		renderOptionRow(context, option, index);
		renderOptionDetail(context, option, !!option.description);
	}
}

function renderQuestionNote(context: QuestionRenderContext) {
	const { lines, question, state, theme, width } = context;
	if (isQuestionNoteOpen(state, question.id)) {
		renderEditorWithIndent(context, " ", UI_TEXT.editorPlaceholderNote);
		return;
	}
	const note = getQuestionNote(state, question.id);
	if (note) {
		pushSavedNote({ lines, note, width, theme, indent: " " });
	}
}

function renderOptionRow(
	context: QuestionRenderContext,
	option: AskDisplayOption,
	index: number
) {
	const { lines, question, state, theme, width } = context;
	const active = index === state.activeOptionIndex;
	const answer = getAnswer(state, question.id);
	const checked = option.isCustomOption
		? Boolean(answer?.customSelected && answer.customText?.trim())
		: isOptionSelected(answer, option.value);
	const focusColor = active ? "accent" : "text";
	const color = checked ? "success" : focusColor;
	const checkbox = checked ? "[x] " : "[ ] ";
	const prefix = question.type === "multi" ? checkbox : "";
	const label = option.isFreeformOnlyOption
		? option.label
		: `${index + 1}. ${prefix}${option.label}`;
	let pointer = active ? "❯ " : "  ";
	if (option.isFreeformOnlyOption) {
		pointer = isInputOpenForQuestion(state, question.id) ? " " : "";
	}
	pushWrappedText(
		lines,
		label,
		width,
		theme,
		color,
		pointer,
		" ".repeat(visibleWidth(pointer))
	);
	renderOptionSubtitle(
		lines,
		option.description,
		option.recommended === true,
		width,
		theme
	);
}

function renderPreviewQuestion(context: QuestionRenderContext) {
	const { lines, options, state, theme, width } = context;
	const active = options[state.activeOptionIndex];
	const list = (listWidth: number) => {
		const rows: string[] = [];
		const listContext = { ...context, lines: rows, width: listWidth };
		for (const [index, option] of options.entries()) {
			renderOptionRow(listContext, option, index);
		}
		return rows;
	};

	if (active?.isCustomOption) {
		lines.push(...list(width));
	} else if (width >= UI_DIMENSIONS.previewWideMinWidth && options.length > 0) {
		const leftWidth = measurePreviewLeftWidth(options, width);
		const rightWidth = Math.max(
			UI_DIMENSIONS.previewMinRightWidth,
			width - leftWidth - 2
		);
		lines.push(
			...mergeColumns(
				list(leftWidth),
				renderPreviewPaneContent(active, theme, rightWidth),
				leftWidth,
				width
			)
		);
	} else {
		lines.push(
			...list(width),
			"",
			...renderPreviewPaneContent(active, theme, width)
		);
	}
	if (active) {
		renderOptionDetail(context, active);
	}
}

function renderOptionDetail(
	context: QuestionRenderContext,
	option: AskDisplayOption,
	suppressLeadingGap = false
) {
	const { lines, question, state, theme, width } = context;
	if (option.isCustomOption) {
		renderCustomAnswer(context, option, suppressLeadingGap);
		return;
	}
	if (isOptionNoteOpen(state, question.id, option.value)) {
		renderEditorWithIndent(context, "     ", UI_TEXT.editorPlaceholderNote);
		return;
	}
	const note = getOptionNote(state, question.id, option.value);
	if (note) {
		pushSavedNote({ lines, note, width, theme, indent: "     " });
	}
}

function renderCustomAnswer(
	context: QuestionRenderContext,
	option: AskDisplayOption,
	suppressLeadingGap: boolean
) {
	const { lines, question, state, theme, width } = context;
	const active = context.options[state.activeOptionIndex] === option;
	const editing = active && isInputOpenForQuestion(state, question.id);
	const text = getAnswer(state, question.id)?.customText;
	if (option.isFreeformOnlyOption && (editing || text) && !suppressLeadingGap) {
		lines.push("");
	}
	if (editing) {
		renderEditorWithIndent(
			context,
			option.isFreeformOnlyOption ? " " : "     ",
			UI_TEXT.editorPlaceholderInput
		);
	} else if (text) {
		pushWrappedText(lines, text, width, theme, "muted", "     ", "     ");
	}
}

function renderEditorWithIndent(
	{ lines, editor, width, theme }: QuestionRenderContext,
	indent: string,
	placeholder: string
) {
	const padding =
		indent === " "
			? UI_DIMENSIONS.editorContentPadding
			: UI_DIMENSIONS.editorIndentedPadding;
	renderEditorBlock({
		lines,
		editorLines: editor.render(
			Math.max(UI_DIMENSIONS.editorMinWidth, width - padding)
		),
		width,
		theme,
		indent,
		availableWidth: width - visibleWidth(indent),
		placeholder,
		isEmpty: editor.getText().length === 0,
	});
}

function renderOptionSubtitle(
	lines: string[],
	description: string | undefined,
	recommended: boolean,
	width: number,
	theme: Theme
) {
	if (!recommended) {
		if (description) {
			pushWrappedText(
				lines,
				description,
				width,
				theme,
				"muted",
				"     ",
				"     "
			);
		}
		return;
	}

	const indent = "     ";
	const text =
		theme.fg("warning", UI_TEXT.recommendedMarker) +
		(description ? theme.fg("muted", ` | ${description}`) : "");
	for (const line of wrapTextWithAnsi(
		text,
		Math.max(1, width - visibleWidth(indent))
	)) {
		lines.push(truncateToWidth(`${indent}${line}`, width));
	}
}
