import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";

export interface AskAnswerModelPreference {
	id: string;
	provider: string;
}

export type AskNotificationChannel =
	| "bell"
	| "osc9"
	| "osc777"
	| { command: string; type: "command" };

export const DEFAULT_ASK_CONFIG = {
	answer: {
		extractionModels: [
			{ provider: "openai-codex", id: "gpt-5.4-mini" },
			{ provider: "github-copilot", id: "gpt-5.4-mini" },
			{ provider: "anthropic", id: "claude-haiku-4-5" },
		] satisfies AskAnswerModelPreference[],
		extractionRetries: 1,
		extractionTimeoutMs: 30_000,
	},
	behaviour: {
		autoSubmitWhenAnsweredWithoutNotes: false,
		confirmDismissWhenDirty: true,
		doublePressReviewShortcuts: true,
		presentSingleAsMulti: false,
		showFooterHints: true,
	},
	notifications: {
		channels: ["bell"] as AskNotificationChannel[],
		enabled: true,
	},
};

export type AskConfig = typeof DEFAULT_ASK_CONFIG;

type ConfigObject = Record<string, unknown>;

function asObject(value: unknown): ConfigObject | undefined {
	return value && typeof value === "object" && !Array.isArray(value)
		? (value as ConfigObject)
		: undefined;
}

export function normalizeAskConfig(raw: unknown): AskConfig {
	const file = asObject(raw);
	const answer = asObject(file?.answer);
	const behaviour = asObject(file?.behaviour);
	const notifications = asObject(file?.notifications);
	const defaults = DEFAULT_ASK_CONFIG;
	return {
		answer: {
			extractionModels: Array.isArray(answer?.extractionModels)
				? answer.extractionModels.filter(isValidModelPreference)
				: defaults.answer.extractionModels,
			extractionRetries: clampInteger(
				answer?.extractionRetries,
				0,
				3,
				defaults.answer.extractionRetries
			),
			extractionTimeoutMs: positiveNumberOrDefault(
				answer?.extractionTimeoutMs,
				defaults.answer.extractionTimeoutMs
			),
		},
		behaviour: mergeBooleans(defaults.behaviour, behaviour),
		notifications: {
			channels: normalizeNotificationChannels(notifications?.channels),
			enabled:
				typeof notifications?.enabled === "boolean"
					? notifications.enabled
					: defaults.notifications.enabled,
		},
	};
}

function mergeBooleans<T extends Record<string, boolean>>(
	defaults: T,
	overrides?: ConfigObject
): T {
	const merged = { ...defaults };
	for (const key of Object.keys(defaults)) {
		const value = overrides?.[key];
		if (typeof value === "boolean") {
			Object.assign(merged, { [key]: value });
		}
	}
	return merged;
}

export interface AskConfigLoad {
	config: AskConfig;
	notice?: string;
}

export async function loadAskConfig(
	agentDir = getAgentDir()
): Promise<AskConfigLoad> {
	const filename = "eko24ive-pi-ask.json";
	for (const path of [
		join(agentDir, "extensions", filename),
		join(agentDir, filename),
	]) {
		try {
			const raw: unknown = JSON.parse(await readFile(path, "utf-8"));
			if (!asObject(raw)) {
				throw new Error("Expected a JSON object");
			}
			return { config: normalizeAskConfig(raw) };
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
				return {
					config: DEFAULT_ASK_CONFIG,
					notice: `Could not read ask config at ${path}. Using defaults.`,
				};
			}
		}
	}
	return { config: DEFAULT_ASK_CONFIG };
}

function normalizeNotificationChannels(
	channels: unknown
): AskNotificationChannel[] {
	if (!Array.isArray(channels)) {
		return DEFAULT_ASK_CONFIG.notifications.channels;
	}
	const normalized = channels.filter(isValidNotificationChannel);
	return normalized.length > 0
		? normalized
		: DEFAULT_ASK_CONFIG.notifications.channels;
}

function isValidNotificationChannel(
	value: unknown
): value is AskNotificationChannel {
	if (value === "bell" || value === "osc9" || value === "osc777") {
		return true;
	}
	const channel = asObject(value);
	return channel?.type === "command" && nonBlank(channel.command);
}

function isValidModelPreference(
	value: unknown
): value is AskAnswerModelPreference {
	const model = asObject(value);
	return nonBlank(model?.provider) && nonBlank(model?.id);
}

function nonBlank(value: unknown): boolean {
	return typeof value === "string" && value.trim().length > 0;
}

function clampInteger(
	value: unknown,
	min: number,
	max: number,
	fallback: number
): number {
	if (typeof value !== "number" || !Number.isFinite(value)) {
		return fallback;
	}
	return Math.max(min, Math.min(max, Math.trunc(value)));
}

function positiveNumberOrDefault(value: unknown, fallback: number): number {
	return typeof value === "number" && Number.isFinite(value) && value > 0
		? value
		: fallback;
}
