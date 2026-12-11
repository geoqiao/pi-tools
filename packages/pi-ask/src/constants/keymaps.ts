import { type KeyId, matchesKey } from "@earendil-works/pi-tui";
import type { AskState } from "../types.ts";

export type AskInputCommand =
	| { kind: "moveTab"; delta: 1 | -1 }
	| { kind: "moveOption"; delta: 1 | -1 }
	| { kind: "toggleMulti" }
	| { kind: "openQuestionNote" }
	| { kind: "openOptionNote" }
	| { kind: "confirm" }
	| { kind: "cancel" }
	| { kind: "changeQuestionType" }
	| { kind: "dismiss" }
	| { kind: "numberShortcut"; digit: number }
	| { kind: "editMoveTab"; delta: 1 | -1 }
	| { kind: "editMoveOption"; delta: 1 | -1 }
	| { kind: "editClose" }
	| { kind: "delegateToEditor" }
	| { kind: "ignore" };

const NAVIGATION_KEYS = [
	[["tab", "right"], { kind: "moveTab", delta: 1 }],
	[["shift+tab", "left"], { kind: "moveTab", delta: -1 }],
	[["up"], { kind: "moveOption", delta: -1 }],
	[["down"], { kind: "moveOption", delta: 1 }],
] as const;

const QUESTION_KEYS = [
	[["space"], { kind: "toggleMulti" }],
	[["t"], { kind: "changeQuestionType" }],
	[["enter"], { kind: "confirm" }],
	[["escape"], { kind: "cancel" }],
	[["shift+n"], { kind: "openQuestionNote" }],
	[["n"], { kind: "openOptionNote" }],
] as const;

function matches(data: string, keys: readonly KeyId[]): boolean {
	return keys.some((key) =>
		key.length === 1 ? data === key : matchesKey(data, key)
	);
}

const DIGIT = /^[1-9]$/;

export function getInputCommand(
	state: AskState,
	data: string,
	editingText = ""
): AskInputCommand {
	if (matchesKey(data, "ctrl+c")) {
		return { kind: "dismiss" };
	}
	const navigation = NAVIGATION_KEYS.find(([keys]) => matches(data, keys))?.[1];
	if (state.view.kind === "input" || state.view.kind === "note") {
		return editingCommand(data, editingText, navigation);
	}
	if (navigation) {
		return navigation;
	}
	return (
		QUESTION_KEYS.find(([keys]) => matches(data, keys))?.[1] ??
		(DIGIT.test(data)
			? { kind: "numberShortcut", digit: Number(data) }
			: { kind: "ignore" })
	);
}

function editingCommand(
	data: string,
	text: string,
	navigation?: (typeof NAVIGATION_KEYS)[number][1]
): AskInputCommand {
	if (matchesKey(data, "escape")) {
		return { kind: "editClose" };
	}
	if (!text && navigation) {
		return {
			kind: navigation.kind === "moveTab" ? "editMoveTab" : "editMoveOption",
			delta: navigation.delta,
		};
	}
	return { kind: "delegateToEditor" };
}

const FOOTER_HINTS = {
	input: "Enter submit · Esc close",
	note: "Enter save · Esc close",
	submit: "1..9 hotkeys · Enter confirm · Esc cancel",
	multi:
		"Space toggle · t question type · Enter continue · n/Shift+N note · Esc dismiss",
	default: "t question type · Enter confirm · n/Shift+N note · Esc dismiss",
};

export function renderFooterText(mode: keyof typeof FOOTER_HINTS): string {
	return ` ${FOOTER_HINTS[mode]}`;
}
