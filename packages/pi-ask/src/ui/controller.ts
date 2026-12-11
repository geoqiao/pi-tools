import type { ExtensionContext, Theme } from "@earendil-works/pi-coding-agent";
import { Editor, type EditorTheme, type TUI } from "@earendil-works/pi-tui";
import {
	type AskConfig,
	type AskConfigLoad,
	loadAskConfig,
} from "../config.ts";
import { getInputCommand } from "../constants/keymaps.ts";
import {
	createQuestionWaitingNotification,
	notifyQuestionWaiting,
} from "../notifications.ts";
import { toAskResult } from "../result.ts";
import {
	applyNumberShortcut,
	cancelFlow,
	confirmCurrentSelection,
	createInitialState,
	cycleCurrentQuestionType,
	dismissFlow,
	enterOptionNoteMode,
	enterQuestionNoteMode,
	getCurrentOption,
	getCurrentQuestion,
	getEditorDraft,
	isSubmitTab,
	moveOption,
	moveTab,
	saveEditorDraft,
	syncStateToSelection,
	toggleCurrentMultiOption,
} from "../state.ts";
import type { AskParams, AskResult, AskState } from "../types.ts";
import { maybeAutoSubmitState } from "./auto-submit.ts";
import { createAskAutocompleteProvider } from "./autocomplete.ts";
import {
	DIRTY_DISMISS_NOTICE,
	shouldConfirmDirtyDismiss,
} from "./dismiss-guard.ts";
import { renderAskScreen } from "./render.ts";
import {
	getReviewShortcutHint,
	resolveReviewShortcutDoublePress,
} from "./review-shortcuts.ts";

interface AskFlowOptions {
	allowFreeform?: boolean;
	presentSingleAsMulti?: boolean;
	settings?: AskConfigLoad;
}

interface AskFlowController {
	config: AskConfig;
	configNotice?: string;
	dismissNotice?: string;
	done: (result: AskResult) => void;
	editor: Editor;
	pendingDismiss?: "cancel" | "dismiss";
	pendingQuestionTypeChangeQuestionId?: string;
	pendingReviewShortcutActionIndex?: number;
	state: AskState;
	theme: Theme;
	tui: TUI;
}

export async function runAskFlow(
	ctx: ExtensionContext,
	params: AskParams,
	options: AskFlowOptions = {}
): Promise<AskResult> {
	const { config, notice } = options.settings ?? (await loadAskConfig());
	const state = createInitialState(params, {
		allowFreeform: options.allowFreeform,
		presentSingleAsMulti:
			options.presentSingleAsMulti ?? config.behaviour.presentSingleAsMulti,
	});
	if (ctx.mode !== "tui") {
		return { ...toAskResult(state), cancelled: true };
	}
	return ctx.ui.custom<AskResult>((tui, theme, _keybindings, done) =>
		createAskFlowController({
			config,
			configNotice: notice,
			done,
			editor: createEditor(tui, theme, ctx.cwd),
			state: syncStateToSelection(state),
			theme,
			tui,
		})
	);
}

function createAskFlowController(controller: AskFlowController) {
	controller.editor.onSubmit = (value) => {
		commitState(controller, saveEditorDraft(controller.state, value, true));
	};
	const question = getCurrentQuestion(controller.state);
	if (question) {
		notifyQuestionWaiting(
			controller.config,
			createQuestionWaitingNotification(question)
		).catch(() => {
			// Notification failures are best-effort.
		});
	}

	return {
		get focused() {
			return controller.editor.focused;
		},
		set focused(value: boolean) {
			controller.editor.focused = value;
		},
		render: (width: number) => renderController(controller, width),
		invalidate() {
			controller.editor.invalidate();
		},
		handleInput(data: string) {
			handleControllerInput(controller, data);
		},
	};
}

function renderController(
	controller: AskFlowController,
	width: number
): string[] {
	const {
		config,
		editor,
		state,
		theme,
		dismissNotice,
		configNotice,
		pendingReviewShortcutActionIndex,
	} = controller;
	return renderAskScreen({
		config,
		editor,
		footerNotice: dismissNotice ?? configNotice,
		reviewShortcutHint: usesDoublePressReview(controller)
			? getReviewShortcutHint(pendingReviewShortcutActionIndex)
			: undefined,
		state,
		theme,
		width,
	});
}

function handleControllerInput(controller: AskFlowController, data: string) {
	const { state, editor } = controller;
	const command = getInputCommand(state, data, editor.getText());
	switch (command.kind) {
		case "ignore":
			return;
		case "delegateToEditor":
			editor.handleInput(data);
			controller.tui.requestRender();
			return;
		case "editClose":
			controller.state = saveEditorDraft(state, editor.getText());
			editor.setText("");
			controller.tui.requestRender();
			return;
		case "editMoveTab":
			commitState(
				controller,
				moveTab(saveEditorDraft(state, editor.getText()), command.delta)
			);
			return;
		case "editMoveOption":
			commitState(
				controller,
				moveOption(saveEditorDraft(state, editor.getText()), command.delta)
			);
			return;
		default:
			handleNavigation(controller, command);
	}
}

type NavigationCommand = Exclude<
	ReturnType<typeof getInputCommand>,
	{
		kind:
			| "ignore"
			| "delegateToEditor"
			| "editClose"
			| "editMoveTab"
			| "editMoveOption";
	}
>;

function handleNavigation(
	controller: AskFlowController,
	command: NavigationCommand
) {
	const { state } = controller;
	if (command.kind !== "changeQuestionType") {
		controller.pendingQuestionTypeChangeQuestionId = undefined;
	}
	if (
		command.kind === "numberShortcut" &&
		handleReviewShortcutNumber(controller, command.digit)
	) {
		return;
	}
	controller.pendingReviewShortcutActionIndex = undefined;
	switch (command.kind) {
		case "moveTab":
			commitState(controller, moveTab(state, command.delta));
			return;
		case "moveOption":
			commitState(controller, moveOption(state, command.delta));
			return;
		case "toggleMulti":
			if (getCurrentQuestion(state)) {
				commitState(controller, toggleCurrentMultiOption(state));
			}
			return;
		case "changeQuestionType":
			handleChangeQuestionType(controller);
			return;
		case "openQuestionNote":
		case "openOptionNote":
			openNote(controller, command.kind);
			return;
		case "confirm":
			commitState(controller, confirmCurrentSelection(state));
			return;
		case "cancel":
		case "dismiss":
			handleExitFlow(controller, command.kind);
			return;
		case "numberShortcut":
			commitState(controller, applyNumberShortcut(state, command.digit));
			return;
		default:
			return;
	}
}

function handleChangeQuestionType(controller: AskFlowController) {
	const question = getCurrentQuestion(controller.state);
	if (!question) {
		return;
	}
	const confirmed =
		controller.pendingQuestionTypeChangeQuestionId === question.id;
	const result = cycleCurrentQuestionType(controller.state, { confirmed });
	controller.pendingDismiss = undefined;
	controller.dismissNotice = result.notice;
	if (result.needsConfirmation) {
		controller.pendingQuestionTypeChangeQuestionId = question.id;
		controller.tui.requestRender();
		return;
	}
	controller.pendingQuestionTypeChangeQuestionId = undefined;
	commitState(controller, result.state);
}

function openNote(
	controller: AskFlowController,
	kind: "openQuestionNote" | "openOptionNote"
) {
	const { state } = controller;
	const question = getCurrentQuestion(state);
	if (!question) {
		return;
	}
	if (kind === "openQuestionNote") {
		commitState(controller, enterQuestionNoteMode(state, question.id));
		return;
	}
	const option = getCurrentOption(state);
	if (option && !option.isCustomOption) {
		commitState(
			controller,
			enterOptionNoteMode(state, question.id, option.value)
		);
	}
}

function commitState(controller: AskFlowController, nextState: AskState) {
	if (nextState.activeTabIndex !== controller.state.activeTabIndex) {
		controller.configNotice = undefined;
		controller.dismissNotice = undefined;
		controller.pendingDismiss = undefined;
	}
	const state = maybeAutoSubmitState(
		syncStateToSelection(nextState),
		controller.config
	);
	controller.state = state;
	if (state.completed) {
		controller.done(toAskResult(state));
		return;
	}
	controller.editor.setText(getEditorDraft(state));
	controller.tui.requestRender();
}

function handleExitFlow(
	controller: AskFlowController,
	kind: "cancel" | "dismiss"
) {
	const { config, editor, pendingDismiss, state } = controller;
	if (
		pendingDismiss !== kind &&
		shouldConfirmDirtyDismiss({ config, state, editingText: editor.getText() })
	) {
		controller.pendingDismiss = kind;
		controller.dismissNotice = DIRTY_DISMISS_NOTICE;
		controller.tui.requestRender();
		return;
	}
	commitState(
		controller,
		kind === "dismiss" ? dismissFlow(state) : cancelFlow(state)
	);
}

function usesDoublePressReview({ state, config }: AskFlowController): boolean {
	return isSubmitTab(state) && config.behaviour.doublePressReviewShortcuts;
}

function handleReviewShortcutNumber(
	controller: AskFlowController,
	digit: number
): boolean {
	if (!usesDoublePressReview(controller)) {
		return false;
	}

	const resolution = resolveReviewShortcutDoublePress(
		digit,
		controller.pendingReviewShortcutActionIndex
	);
	if (resolution.actionIndex === undefined) {
		return false;
	}

	controller.pendingReviewShortcutActionIndex = resolution.pendingActionIndex;
	const nextState = resolution.confirmed
		? applyNumberShortcut(controller.state, digit)
		: {
				...controller.state,
				activeSubmitActionIndex: resolution.actionIndex,
			};
	commitState(controller, nextState);
	return true;
}

function createEditor(tui: TUI, theme: Theme, cwd: string) {
	const editor = new Editor(tui, createEditorTheme(theme));
	editor.setAutocompleteProvider(createAskAutocompleteProvider(cwd));
	return editor;
}

function createEditorTheme(theme: Theme): EditorTheme {
	return {
		borderColor: (text) => theme.fg("accent", text),
		selectList: {
			description: (text) => theme.fg("muted", text),
			noMatch: (text) => theme.fg("warning", text),
			scrollInfo: (text) => theme.fg("dim", text),
			selectedPrefix: (text) => theme.fg("accent", text),
			selectedText: (text) => theme.fg("accent", text),
		},
	};
}
