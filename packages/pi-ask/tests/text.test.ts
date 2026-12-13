import assert from "node:assert/strict";
import test from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { wrapText } from "../src/text.ts";

const WORD_SPLIT_PATTERN = /\s+/;

test("wrapText wraps prose", () => {
	assert.deepEqual(wrapText("hello world from pi", 8), [
		"hello",
		"world",
		"from pi",
	]);
});

test("wrapText preserves blank lines and indentation", () => {
	assert.deepEqual(wrapText("Title\n\n  indented text", 12), [
		"Title",
		"",
		"  indented",
		"  text",
	]);
});

test("wrapText breaks long words", () => {
	assert.deepEqual(wrapText("supercalifragilistic", 5), [
		"super",
		"calif",
		"ragil",
		"istic",
	]);
});

// Reference behavior measures the entire line at every break opportunity.
function referenceWrapText(text: string, width: number): string[] {
	return text.split("\n").flatMap((paragraph) => {
		const indent = paragraph.slice(
			0,
			paragraph.length - paragraph.trimStart().length
		);
		const body = paragraph.trim();
		if (!body) {
			return [indent];
		}
		const available = Math.max(1, width - visibleWidth(indent));
		const lines: string[] = [];
		let current = "";
		for (const word of body.split(WORD_SPLIT_PATTERN)) {
			const candidate = current ? `${current} ${word}` : word;
			if (visibleWidth(candidate) <= available) {
				current = candidate;
				continue;
			}
			if (current) {
				lines.push(current);
			}
			if (visibleWidth(word) <= available) {
				current = word;
				continue;
			}
			current = "";
			for (const character of word) {
				if (current && visibleWidth(current + character) > available) {
					lines.push(current);
					current = "";
				}
				current += character;
			}
			lines.push(current);
			current = "";
		}
		if (current) {
			lines.push(current);
		}
		return lines.map((line) => indent + line);
	});
}

test("long Chinese options wrap line for line like the original across widths and styles", () => {
	const longChinese = "请确认托管部署方案和自动回滚设置㐀".repeat(69);
	const samples = [
		longChinese,
		`选项 ${longChinese} 附加说明`,
		`\x1b[31m${longChinese}\x1b[0m`,
		"汉字ＷＡ e\u0301 👩‍💻 Ｚ 𠀀中文\n\n  次行",
	];
	for (const sample of samples) {
		for (const indent of ["", "  ", "\t"]) {
			for (const width of [1, 2, 3, 7, 21, 40, 79, 80, 160]) {
				const text = indent + sample;
				assert.deepEqual(
					wrapText(text, width),
					referenceWrapText(text, width),
					`width ${width}, indent ${JSON.stringify(indent)}`
				);
			}
		}
	}
});
