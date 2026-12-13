import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { after, before } from "node:test";
import { findLatestPayloadInCurrentBranch } from "../src/ask-payload-store.ts";
import {
	ASK_PENDING_DISMISSED_ENTRY_TYPE,
	findPendingAskToolCall,
} from "../src/pending-ask.ts";
import { registerPendingAskResume } from "../src/resume-pending-ask.ts";
import type { AskParams } from "../src/types.ts";

const previousAgentDir = process.env.PI_CODING_AGENT_DIR;
let agentDir: string;

before(async () => {
	agentDir = await mkdtemp(join(tmpdir(), "pi-ask-resume-"));
	await writeFile(
		join(agentDir, "eko24ive-pi-ask.json"),
		JSON.stringify({ notifications: { enabled: false } })
	);
	process.env.PI_CODING_AGENT_DIR = agentDir;
});

after(async () => {
	if (previousAgentDir === undefined) {
		delete process.env.PI_CODING_AGENT_DIR;
	} else {
		process.env.PI_CODING_AGENT_DIR = previousAgentDir;
	}
	await rm(agentDir, { recursive: true, force: true });
});

const CANVAS_RE = /Canvas/;

const params: AskParams = {
	title: "Choose engine",
	questions: [
		{
			id: "engine",
			prompt: "Chart engine?",
			options: [
				{ value: "canvas", label: "Canvas" },
				{ value: "svg", label: "SVG" },
			],
		},
	],
};

function assistantMessage(content: unknown[], stopReason = "toolUse") {
	return {
		type: "message",
		message: { role: "assistant", content, stopReason },
	};
}

function askToolCall(id: string, argumentsValue: unknown = params) {
	return assistantMessage([
		{ type: "toolCall", id, name: "ask_user", arguments: argumentsValue },
	]);
}

function toolResult(toolCallId: string) {
	return {
		type: "message",
		message: { role: "toolResult", toolCallId, toolName: "ask_user" },
	};
}

function storedPayload(
	sourceEntryId: string,
	storedParams: unknown = params,
	version = 1
) {
	return {
		type: "custom",
		customType: "ask:payload",
		data: {
			version,
			source: "tool",
			params: storedParams,
			sourceEntryId,
			timestamp: 1,
		},
	};
}

function dismissed(toolCallId: string) {
	return {
		type: "custom",
		customType: ASK_PENDING_DISMISSED_ENTRY_TYPE,
		data: { toolCallId },
	};
}

function scannerContext(branch: unknown[]) {
	return { sessionManager: { getBranch: () => branch } } as never;
}

test("pending ask scan selects the newest unresolved valid ask_user call", () => {
	const pending = findPendingAskToolCall(
		scannerContext([
			askToolCall("call-1"),
			storedPayload("call-1"),
			askToolCall("call-2"),
			storedPayload("call-2"),
			toolResult("call-2"),
			askToolCall("call-3", { questions: [] }),
		])
	);

	assert.deepEqual(pending, { params, toolCallId: "call-1" });
});

test("pending ask scan prefers stored payload and validates original fallback", () => {
	const persisted = { ...params, title: "Persisted" };
	assert.equal(
		findPendingAskToolCall(
			scannerContext([
				askToolCall("call-1", { ...params, title: "Recorded" }),
				storedPayload("call-1", persisted),
			])
		)?.params,
		persisted
	);
	assert.deepEqual(
		findPendingAskToolCall(
			scannerContext([askToolCall("call-2"), storedPayload("call-2", {}, 99)])
		),
		{ params, toolCallId: "call-2" }
	);
	assert.equal(
		findPendingAskToolCall(scannerContext([askToolCall("call-3", {})])),
		undefined
	);
});

test("pending dismissal resolves automatic recovery but preserves manual replay", () => {
	const branch = [
		askToolCall("call-1"),
		storedPayload("call-1"),
		dismissed("call-1"),
	];
	assert.equal(findPendingAskToolCall(scannerContext(branch)), undefined);
	assert.equal(
		findLatestPayloadInCurrentBranch(scannerContext(branch), "tool").data
			?.params,
		params
	);
});

test("pending recovery restores the newest valid payload for the same call in full", () => {
	const old = {
		title: "Original",
		questions: [
			{
				id: "engine",
				prompt: "Old question?",
				type: "preview" as const,
				options: [{ value: "canvas", label: "Canvas", preview: "Old preview" }],
			},
		],
	};
	const latest = {
		title: "Revised",
		questions: [
			{
				...old.questions[0],
				prompt: "New question?",
				options: [{ value: "svg", label: "SVG", preview: "New preview" }],
			},
		],
	};
	const branch = [
		askToolCall("preview-call", old),
		storedPayload("preview-call", old),
		storedPayload("preview-call", latest),
		storedPayload("preview-call", { questions: [] }),
		storedPayload("different-call"),
	];
	assert.deepEqual(findPendingAskToolCall(scannerContext(branch)), {
		params: latest,
		toolCallId: "preview-call",
	});
});

test("pending ask resume scans only startup, resume, and fork TUI events", () => {
	let sessionStartHandler: ((event: any, ctx: any) => void) | undefined;

	registerPendingAskResume({
		on(event: string, handler: (event: any, ctx: any) => void) {
			if (event === "session_start") {
				sessionStartHandler = handler;
			}
		},
	} as never);
	assert(sessionStartHandler);

	const branchReads: string[] = [];
	for (const reason of ["startup", "resume", "fork", "new", "reload"]) {
		sessionStartHandler(
			{ type: "session_start", reason },
			{
				mode: "tui",
				sessionManager: {
					getBranch() {
						branchReads.push(reason);
						return [];
					},
				},
			}
		);
	}
	sessionStartHandler(
		{ type: "session_start", reason: "startup" },
		{
			mode: "rpc",
			sessionManager: {
				getBranch() {
					branchReads.push("rpc");
					return [];
				},
			},
		}
	);

	assert.deepEqual(branchReads, ["startup", "resume", "fork"]);
});

test("resumed submit persists one dismissal and delivers a canonical answer", {
	timeout: 2000,
}, async () => {
	const branch: unknown[] = [askToolCall("call-1"), storedPayload("call-1")];

	let resolveDelivery: (() => void) | undefined;
	const delivery = new Promise<void>((resolve) => {
		resolveDelivery = resolve;
	});
	const harness = createResumeHarness(branch, {
		idle: false,
		keys: ["1", "\r"],
		onSend: () => resolveDelivery?.(),
	});

	assert.equal(harness.start("resume"), undefined);
	await delivery;
	assert.deepEqual(harness.dismissedToolCallIds, ["call-1"]);
	assert.match(harness.sentMessages[0]?.text ?? "", CANVAS_RE);
	assert.deepEqual(harness.sentMessages[0]?.options, { deliverAs: "followUp" });
});

test("resumed cancel persists one dismissal and does not reopen", {
	timeout: 2000,
}, async () => {
	const branch: unknown[] = [askToolCall("call-1"), storedPayload("call-1")];

	let resolveCancellation: (() => void) | undefined;
	const cancellation = new Promise<void>((resolve) => {
		resolveCancellation = resolve;
	});
	const harness = createResumeHarness(branch, {
		keys: ["\x1b"],
		onDismissNotice: () => resolveCancellation?.(),
	});

	harness.start("startup");
	await cancellation;
	await new Promise<void>((resolve) => setImmediate(resolve));
	harness.start("resume");
	await new Promise<void>((resolve) => setImmediate(resolve));

	assert.deepEqual(harness.dismissedToolCallIds, ["call-1"]);
	assert.equal(harness.sentMessages.length, 0);
	assert.equal(harness.openCount(), 1);
});

function createResumeHarness(
	branch: unknown[],
	options: {
		idle?: boolean;
		keys: string[];
		onDismissNotice?: () => void;
		onSend?: (text: string, sendOptions: unknown) => void;
	}
) {
	let sessionStartHandler: ((event: any, ctx: any) => void) | undefined;
	const dismissedToolCallIds: string[] = [];
	let opens = 0;
	const sentMessages: Array<{ text: string; options: unknown }> = [];

	registerPendingAskResume({
		on(event: string, handler: (event: any, ctx: any) => void) {
			if (event === "session_start") {
				sessionStartHandler = handler;
			}
		},
		appendEntry(customType: string, data: { toolCallId: string }) {
			branch.push({ type: "custom", customType, data });
			dismissedToolCallIds.push(data.toolCallId);
		},
		sendUserMessage(text: string, sendOptions: unknown) {
			sentMessages.push({ text, options: sendOptions });
			options.onSend?.(text, sendOptions);
		},
	} as never);
	assert(sessionStartHandler);

	const ctx = {
		cwd: process.cwd(),
		isIdle: () => options.idle ?? true,
		mode: "tui",
		sessionManager: { getBranch: () => branch },
		ui: {
			custom(
				callback: (...args: any[]) => { handleInput(data: string): void }
			) {
				opens++;
				return new Promise((resolve) => {
					const component = callback(
						{
							requestRender() {
								// Rendering is not needed for this lifecycle test.
							},
						},
						plainTheme(),
						{},
						resolve
					);
					for (const key of options.keys) {
						component.handleInput(key);
					}
				});
			},
			notify(message: string) {
				if (message.startsWith("Unanswered ask_user form dismissed")) {
					options.onDismissNotice?.();
				}
			},
			setWorkingVisible() {
				// The harness only checks lifecycle behavior.
			},
		},
	};

	return {
		dismissedToolCallIds,
		sentMessages,
		openCount: () => opens,
		start(reason: "startup" | "resume" | "fork") {
			return sessionStartHandler?.({ type: "session_start", reason }, ctx);
		},
	};
}

function plainTheme() {
	return {
		bg(_color: string, text: string) {
			return text;
		},
		fg(_color: string, text: string) {
			return text;
		},
	};
}
