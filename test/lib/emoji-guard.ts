/**
 * @file emoji 符号扫描：按 Unicode 属性识别 emoji，供守卫测试与元测试共用。
 * @packageDocumentation
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/** 一处 emoji 命中。 */
export interface EmojiHit {
	/** 相对扫描根的文件路径。 */
	file: string;
	/** 命中行号（1 起）。 */
	line: number;
	/** 命中列号（1 起）。 */
	column: number;
	/** 命中的字符。 */
	char: string;
}

/** Emoji_Presentation 字符或变体选择符 VS16，覆盖带选择符的组合形态。 */
const EMOJI_RE = /[\p{Emoji_Presentation}\uFE0F]/u;

/** 不参与检查的目录：非版本控制产物、编辑器缓存与二进制数据目录。 */
const SKIP_DIRS = new Set([
	"node_modules",
	".git",
	".history",
	".codegraph",
	".mimosa",
	"dist",
	"db",
	".wmtj-re",
	".wenmo-oracle",
	".dsh",
	".script_test",
]);

/** 参与检查的文本扩展名。 */
const TEXT_EXTS = new Set([".ts", ".md", ".json", ".jsonc", ".yaml", ".yml", ".py"]);

/**
 * 扫描目录下所有受管文本文件的 emoji 命中。
 *
 * @param root - 扫描根（绝对路径）
 * @returns 命中列表，按文件路径与行列顺序排列
 */
export function scanEmoji(root: string): EmojiHit[] {
	const hits: EmojiHit[] = [];
	const walk = (dir: string): void => {
		for (const name of readdirSync(dir).sort()) {
			const full = join(dir, name);
			const stat = statSync(full);
			if (stat.isDirectory()) {
				if (!SKIP_DIRS.has(name)) walk(full);
				continue;
			}
			const dot = name.lastIndexOf(".");
			if (dot === -1 || !TEXT_EXTS.has(name.slice(dot))) continue;
			const text = readFileSync(full, "utf8");
			text.split(/\r?\n/).forEach((line, i) => {
				const m = EMOJI_RE.exec(line);
				if (!m) return;
				hits.push({
					file: full.slice(root.length + 1),
					line: i + 1,
					column: m.index + 1,
					char: m[0],
				});
			});
		}
	};
	walk(root);
	return hits;
}
