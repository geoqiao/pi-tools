import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
	DEFAULT_ASK_CONFIG,
	loadAskConfig,
	normalizeAskConfig,
} from "../src/config.ts";

const LEGACY_FILE = "eko24ive-pi-ask.json";

test("old config versions and partial unversioned files retain valid settings", () => {
	for (const schemaVersion of [undefined, 1, 2, 3, 4, 5]) {
		const config = normalizeAskConfig({
			schemaVersion,
			behaviour: { presentSingleAsMulti: true, showFooterHints: "false" },
			answer: {
				extractionModels: [{ provider: "local", id: "model" }, null],
				extractionRetries: 20,
				extractionTimeoutMs: -1,
			},
			notifications: { channels: ["osc9", "removed"], enabled: false },
			keymaps: { editor: { submit: ["ctrl+k"] } },
		});
		assert.deepEqual(config, {
			answer: {
				...DEFAULT_ASK_CONFIG.answer,
				extractionModels: [{ provider: "local", id: "model" }],
				extractionRetries: 3,
			},
			behaviour: {
				...DEFAULT_ASK_CONFIG.behaviour,
				presentSingleAsMulti: true,
			},
			notifications: { channels: ["osc9"], enabled: false },
		});
	}
});

test("config reads the old path as a fallback and leaves malformed files intact", async (t) => {
	const dir = await mkdtemp(join(tmpdir(), "pi-ask-config-"));
	t.after(() => rm(dir, { force: true, recursive: true }));
	assert.deepEqual(await loadAskConfig(dir), { config: DEFAULT_ASK_CONFIG });

	await writeFile(
		join(dir, LEGACY_FILE),
		JSON.stringify({ behaviour: { showFooterHints: false } })
	);
	assert.equal(
		(await loadAskConfig(dir)).config.behaviour.showFooterHints,
		false
	);

	await mkdir(join(dir, "extensions"));
	const path = join(dir, "extensions", LEGACY_FILE);
	await writeFile(path, JSON.stringify({ notifications: { enabled: false } }));
	const { config, notice } = await loadAskConfig(dir);
	assert.equal(config.notifications.enabled, false);
	assert.equal(config.behaviour.showFooterHints, true);
	assert.equal(notice, undefined);

	await writeFile(path, "{");
	const malformed = await loadAskConfig(dir);
	assert.deepEqual(malformed.config, DEFAULT_ASK_CONFIG);
	assert(malformed.notice?.includes(path));
	assert.equal(await readFile(path, "utf-8"), "{");
});
