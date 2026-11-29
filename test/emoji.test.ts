/**
 * @file emoji 守卫元测试与全仓 emoji 合规扫描。
 */
// ── emoji 守卫（元测试 + 全仓扫描）──
//
// 本文件是 test/lib/emoji-guard.ts 的唯一消费者。两件事：
//
//   一、喂守卫一棵构造的临时目录树，验它的识别边界与扫描范围对不对；
//   二、对全仓受管文本跑一次真扫描，零命中才算过。
//
// 为什么必须做第一件事：守卫的失效方式是「什么都没扫到却一片绿」。目录写歪、
// 正则写坏、把非 emoji 符号误判成 emoji 而淹没真命中，都不会让任何东西变红。
// 构造树才能验证识别边界；真扫描只验证结果为空，而空结果也可能是守卫没工作。
//
// 本文件只写 mkdtemp 造的临时树，对本仓只读不写。
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { scanEmoji } from "./lib/emoji-guard.ts";
import { REPO_ROOT } from "./lib/skills.ts";

/** 造一棵临时目录树，返回其路径；调用方负责在 finally 里 rmSync 掉。 */
const makeTree = (files: Record<string, string>): string => {
	const root = mkdtempSync(join(tmpdir(), "emoji-guard-"));
	for (const [name, content] of Object.entries(files)) {
		const full = join(root, name);
		mkdirSync(join(full, ".."), { recursive: true });
		writeFileSync(full, content, "utf8");
	}
	return root;
};

describe("emoji 守卫元测试", () => {
	it("默认呈现的 emoji 与带变体符的组合都抓得到", () => {
		const root = makeTree({ "a.md": "line one\n第二行 " + String.fromCodePoint(0x274C) + " 结束\n第三行 " + String.fromCodePoint(0x26A0, 0xFE0F) + " 提示\n" });
		try {
			const hits = scanEmoji(root);
			assert.equal(hits.length, 2);
			assert.deepEqual(hits.map(h => [h.file, h.line, h.char]), [["a.md", 2, String.fromCodePoint(0x274C)], ["a.md", 3, String.fromCodePoint(0xFE0F)]]);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("非 emoji 符号不误伤：单独警告符、对勾、叉号", () => {
		const root = makeTree({ "a.ts": "// 警告 ⚠ 仍保留\n// 通过 ✔ 失败 ✖\n" });
		try {
			assert.deepEqual(scanEmoji(root), []);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("跳过非受管目录与非文本扩展名", () => {
		const root = makeTree({
			"keep.md": "正常文本\n",
			"node_modules/x.md": String.fromCodePoint(0x274C) + " 依赖里的命中不算\n",
			"db/y.md": String.fromCodePoint(0x274C) + " 数据目录的命中不算\n",
			"z.bin": String.fromCodePoint(0x274C) + " 非文本不算\n",
		});
		try {
			assert.deepEqual(scanEmoji(root), []);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("空目录零命中", () => {
		const root = makeTree({});
		try {
			assert.deepEqual(scanEmoji(root), []);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});

describe("全仓 emoji 扫描", () => {
	it("受管文本零 emoji 命中", () => {
		const hits = scanEmoji(REPO_ROOT);
		assert.deepEqual(
			hits.slice(0, 30),
			[],
			`发现 ${hits.length} 处 emoji，前 30 处：${JSON.stringify(hits.slice(0, 30))}`,
		);
	});
});
