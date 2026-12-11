import { hasAnswerNotes } from "../answers.ts";
import type { AskConfig } from "../config.ts";
import { isQuestionAnswered, isSubmitTab } from "../state.ts";
import type { AskState } from "../types.ts";

export function maybeAutoSubmitState(
	state: AskState,
	config: AskConfig
): AskState {
	if (
		config.behaviour.autoSubmitWhenAnsweredWithoutNotes &&
		!state.completed &&
		!state.cancelled &&
		isSubmitTab(state) &&
		state.questions.every(
			({ id }) =>
				isQuestionAnswered(state, id) && !hasAnswerNotes(state.answers[id])
		)
	) {
		return { ...state, completed: true, mode: "submit" };
	}
	return state;
}
