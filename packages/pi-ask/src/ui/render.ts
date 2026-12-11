import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import {
	type Editor,
	truncateToWidth,
	visibleWidth,
} from "@earendil-works/pi-tui";
import type { AskConfig } from "../config.ts";
import { renderFooterText } from "../constants/keymaps.ts";
import {
	getCurrentQuestion,
	getRenderableOptions,
	isQuestionAnswered,
	isSubmitTab,
} from "../state.ts";
import { wrapText } from "../text.ts";
import type { AskState } from "../types.ts";
import { renderQuestionScreen } from "./render-question.ts";
import { renderSubmitScreen } from "./render-submit.ts";

type Theme = ExtensionContext["ui"]["theme"];

export function renderAskScreen(args: {
	config: AskConfig;
	footerNotice?: string;
	reviewShortcutHint?: string;
	state: AskState;
	theme: Theme;
	width: number;
	editor: Editor;
}): string[] {
	const {
		config,
		footerNotice,
		reviewShortcutHint,
		state,
		theme,
		width,
		editor,
	} = args;
	const lines: string[] = [];
	const question = getCurrentQuestion(state);
	const options = getRenderableOptions(question);

	renderFrameHeader({ lines, state, theme, width });

	if (isSubmitTab(state)) {
		renderSubmitScreen(lines, state, theme, width, reviewShortcutHint);
	} else if (question) {
		renderQuestionScreen({
			lines,
			state,
			question,
			options,
			theme,
			width,
			editor,
		});
	}

	renderFrameFooter({ config, footerNotice, lines, state, theme, width });
	return lines;
}

function renderFrameHeader(args: {
	lines: string[];
	state: AskState;
	theme: Theme;
	width: number;
}) {
	const { lines, state, theme, width } = args;
	const add = (text = "") => lines.push(truncateToWidth(text, width));

	add(theme.fg("accent", "─".repeat(Math.max(1, width))));
	if (state.title) {
		add(` ${theme.fg("accent", theme.bold(state.title))}`);
		add();
	}
	add(renderTabs(state, theme, width));
	add();
}

function renderFrameFooter(args: {
	config: AskConfig;
	footerNotice?: string;
	lines: string[];
	state: AskState;
	theme: Theme;
	width: number;
}) {
	const { config, footerNotice, lines, state, theme, width } = args;
	const add = (text = "") => lines.push(truncateToWidth(text, width));
	const footer = renderFooter(config, state, width);
	const noticeLines = footerNotice ? wrapText(footerNotice, width) : [];
	if (noticeLines.length > 0 || footer.length > 0) {
		add();
		for (const line of noticeLines) {
			add(theme.fg("warning", line));
		}
		for (const line of footer) {
			add(theme.fg("dim", line));
		}
	}
	add(theme.fg("accent", "─".repeat(Math.max(1, width))));
}

const TAB_PREFIX = " ← ";
const TAB_SUFFIX = " →";

function renderTabs(state: AskState, theme: Theme, width: number): string {
	const tabs = state.questions.map((question, index) => {
		const active = state.activeTabIndex === index;
		const answered = isQuestionAnswered(state, question.id);
		const marker = answered ? "☒" : "☐";
		const text = ` ${marker} ${question.label} `;
		return {
			width: visibleWidth(text),
			render: active
				? theme.bg("selectedBg", theme.fg("text", text))
				: theme.fg(answered ? "success" : "muted", text),
		};
	});

	const reviewText = " ☰ Review ";
	tabs.push({
		width: visibleWidth(reviewText),
		render: isSubmitTab(state)
			? theme.bg("selectedBg", theme.fg("text", reviewText))
			: theme.fg("success", reviewText),
	});

	const activeIndex = Math.min(state.activeTabIndex, tabs.length - 1);
	const availableTabWidth = Math.max(
		1,
		width - visibleWidth(TAB_PREFIX) - visibleWidth(TAB_SUFFIX)
	);
	const { start, end } = getVisibleTabRange(
		tabs.map((tab) => tab.width),
		activeIndex,
		availableTabWidth
	);
	const leftArrow = theme.fg("dim", TAB_PREFIX.trimStart());
	const rightArrow = theme.fg("dim", TAB_SUFFIX);
	const visibleTabs = tabs
		.slice(start, end + 1)
		.map((tab) => tab.render)
		.join(" ");
	return truncateToWidth(
		`${TAB_PREFIX[0]}${leftArrow}${visibleTabs}${rightArrow}`,
		width
	);
}

function getVisibleTabRange(
	widths: number[],
	activeIndex: number,
	availableWidth: number
): { start: number; end: number } {
	let start = activeIndex;
	let end = activeIndex;
	let usedWidth = widths[activeIndex];
	let preferRight = activeIndex <= widths.length - activeIndex - 1;
	while (true) {
		const left = start - 1;
		const right = end + 1;
		const candidates = preferRight ? [right, left] : [left, right];
		const next = candidates.find(
			(index) =>
				widths[index] !== undefined &&
				usedWidth + 1 + widths[index] <= availableWidth
		);
		if (next === undefined) {
			return { start, end };
		}
		start = Math.min(start, next);
		end = Math.max(end, next);
		usedWidth += 1 + widths[next];
		preferRight = !preferRight;
	}
}

function renderFooter(
	config: AskConfig,
	state: AskState,
	width: number
): string[] {
	if (!config.behaviour.showFooterHints) {
		return [];
	}
	let footer: string;
	if (state.view.kind === "input") {
		footer = renderFooterText("input");
	} else if (state.view.kind === "note") {
		footer = renderFooterText("note");
	} else if (isSubmitTab(state)) {
		footer = renderFooterText("submit");
	} else {
		const question = getCurrentQuestion(state);
		footer = renderFooterText(question?.type === "multi" ? "multi" : "default");
	}
	return wrapDelimitedFooterHints(footer, width);
}

function wrapDelimitedFooterHints(footer: string, width: number): string[] {
	const lines: string[] = [];
	for (const chunk of footer.split(" · ")) {
		const current = lines.at(-1);
		const joined = current ? `${current} · ${chunk}` : chunk;
		if (current && visibleWidth(joined) <= width) {
			lines[lines.length - 1] = joined;
		} else {
			lines.push(...wrapText(chunk, width));
		}
	}
	return lines;
}
