import type { AskConfig } from "../config.ts";
import type { AskState } from "../types.ts";

export const DIRTY_DISMISS_NOTICE =
	"Unsaved ask answers or drafts. Press cancel/dismiss again to discard.";

export function shouldConfirmDirtyDismiss(args: {
	config: AskConfig;
	state: AskState;
	editingText?: string;
}): boolean {
	return (
		args.config.behaviour.confirmDismissWhenDirty &&
		hasDirtyFlowState(args.state, args.editingText)
	);
}

export function hasDirtyFlowState(state: AskState, editingText = ""): boolean {
	return Object.keys(state.answers).length > 0 || editingText.length > 0;
}
