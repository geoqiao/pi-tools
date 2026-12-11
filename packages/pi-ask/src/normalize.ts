import type {
	AskOption,
	AskParams,
	AskQuestion,
	AskQuestionInput,
	AskValidationIssue,
} from "./types.ts";

export interface ValidationOptions {
	allowFreeform?: boolean;
	presentSingleAsMulti?: boolean;
}

export function normalizeQuestions(
	params: AskParams,
	options: ValidationOptions = {}
): AskQuestion[] {
	const issues = collectValidationIssues(params, options);
	if (issues.length > 0) {
		throw new Error(issues[0]?.message ?? "Invalid ask_user payload");
	}
	return params.questions.map((question, index) =>
		normalizeQuestion(question, index, options)
	);
}

export function collectValidationIssues(
	params: AskParams,
	options: ValidationOptions = {}
): AskValidationIssue[] {
	if (params.questions.length === 0) {
		return [
			{ path: "questions", message: "At least one question is required" },
		];
	}
	const issues: AskValidationIssue[] = [];
	const questionIds = new Set<string>();
	for (const [index, question] of params.questions.entries()) {
		validateQuestion(question, index, questionIds, issues, options);
	}
	return issues;
}

export function prepareAskParams(input: unknown): unknown {
	if (!(isRecord(input) && Array.isArray(input.questions))) {
		return input;
	}
	return {
		...input,
		questions: input.questions.map((question) => {
			if (!(isRecord(question) && Array.isArray(question.options))) {
				return question;
			}
			return {
				...question,
				options: question.options.map(prepareOption),
			};
		}),
	};
}

function prepareOption(input: unknown): unknown {
	if (!isRecord(input)) {
		return input;
	}
	if (
		input.label !== undefined &&
		!(typeof input.label === "string" && !input.label.trim())
	) {
		return input;
	}
	if (typeof input.value !== "string") {
		return input;
	}
	const words = input.value.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
	if (!words) {
		return input;
	}
	return {
		...input,
		label: words.charAt(0).toUpperCase() + words.slice(1),
	};
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return !!value && typeof value === "object" && !Array.isArray(value);
}

function normalizeQuestion(
	question: AskQuestionInput,
	index: number,
	options: ValidationOptions = {}
): AskQuestion {
	const requestedType = normalizeQuestionType(question.type);
	const presentedType =
		options.presentSingleAsMulti && requestedType === "single"
			? "multi"
			: requestedType;
	return {
		id: question.id.trim(),
		label: question.label?.trim() || `Q${index + 1}`,
		prompt: question.prompt.trim(),
		type: presentedType,
		...(presentedType === requestedType
			? {}
			: { requestedType, presentedType }),
		required: question.required ?? false,
		options: question.options.map(normalizeOption),
	};
}

function normalizeOption(option: AskOption): AskOption {
	return {
		value: option.value.trim(),
		label: option.label.trim(),
		description: option.description?.trim() || undefined,
		preview: option.preview?.trim() || undefined,
		...(option.recommended === undefined
			? {}
			: { recommended: option.recommended }),
		...(option.freeform ? { freeform: true } : {}),
	};
}

function validateQuestion(
	question: AskQuestionInput,
	index: number,
	questionIds: Set<string>,
	issues: AskValidationIssue[],
	options: ValidationOptions
) {
	const path = `questions[${index}]`;
	const prefix = `Question ${index + 1}`;
	const id = question.id?.trim();
	const { type } = question;
	if (
		type !== undefined &&
		type !== "single" &&
		type !== "multi" &&
		type !== "preview"
	) {
		issues.push({
			path: `${path}.type`,
			message: `${prefix}: invalid type ${JSON.stringify(type)}; expected "single", "multi", or "preview"`,
		});
	}
	checkIdentifier(id, questionIds, issues, `${path}.id`, prefix, "question id");
	if (!question.prompt?.trim()) {
		issues.push({
			path: `${path}.prompt`,
			message: `${prefix}: prompt is required`,
		});
	}
	const optionsIssue = getOptionsIssue(question.options, options.allowFreeform);
	if (optionsIssue) {
		issues.push({
			path: `${path}.options`,
			message: `${prefix}: ${optionsIssue}`,
		});
	}

	const optionValues = new Set<string>();
	for (const [optionIndex, option] of question.options.entries()) {
		validateOption(
			option,
			optionValues,
			issues,
			`${path}.options[${optionIndex}]`,
			`${prefix}, option ${optionIndex + 1}`,
			type === "preview"
		);
	}
}

function getOptionsIssue(
	options: AskOption[],
	allowFreeform = false
): string | undefined {
	if (options.length === 0) {
		return "at least one option is required";
	}
	if (options.some((option) => option.freeform)) {
		if (!allowFreeform) {
			return "freeform options are only supported for /answer forms";
		}
		if (options.length > 1) {
			return "freeform options must be the only option";
		}
	}
}

function validateOption(
	option: AskOption,
	optionValues: Set<string>,
	issues: AskValidationIssue[],
	path: string,
	prefix: string,
	needsPreview: boolean
) {
	checkIdentifier(
		option.value?.trim(),
		optionValues,
		issues,
		`${path}.value`,
		prefix,
		"option value"
	);
	if (!option.label?.trim()) {
		issues.push({
			path: `${path}.label`,
			message: `${prefix}: label is required`,
		});
	}
	if (needsPreview && !option.preview?.trim()) {
		issues.push({
			path: `${path}.preview`,
			message: `${prefix}: preview questions require preview text for every option; add preview text or use type "single" instead`,
		});
	}
}

function checkIdentifier(
	value: string | undefined,
	seen: Set<string>,
	issues: AskValidationIssue[],
	path: string,
	prefix: string,
	description: string
) {
	if (!value) {
		issues.push({
			path,
			message: `${prefix}: ${description === "question id" ? "id" : "value"} is required`,
		});
		return;
	}
	if (seen.has(value)) {
		issues.push({
			path,
			message: `${prefix}: duplicate ${description} "${value}"`,
		});
	}
	seen.add(value);
}

function normalizeQuestionType(
	value: AskQuestionInput["type"]
): AskQuestion["type"] {
	return value === "multi" || value === "preview" ? value : "single";
}
