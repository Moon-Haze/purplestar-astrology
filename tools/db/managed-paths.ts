/** @file 生成物托管清单。非生成器「自报」（生成器 import 即写盘，闸门 import 会跑整流程）；
 * 两侧都消费本单，消弭「生成器加托管面、闸门不知道」的 miss，改托管面即改本单、
 * 生成器自证对齐（不对齐当场炸，宁炸不漂）。路径相对仓库根，手写件 docs/manual/README.md 不列；
 * 60-方法另有手写页不清空，无本地生成器按名拦截。
 */
/** 基线。 */
export const MANUAL_MANAGED_PATHS = [
	"docs/manual/combo-frequency.md",
	"docs/manual/geju-audit.md",
] as const;
/** 分区。 */
export const NOTES_MANAGED_DIRS = [
	"10-星曜",
	"20-宫位",
	"30-格局",
	"40-四化",
	"50-疾厄",
	"55-古籍",
	"70-课程笔记",
	"75-主星论断",
	"85-合盘断语",
] as const;
/** 60-方法。 */
export const NOTES_MANAGED_METHOD_FILES = ["引文真伪分级.md", "已核对论断"] as const;
/** 语料。 */
export const TIANJI_MANAGED_PATHS = ["scripts/corpus/data/tianji.ts"] as const;
/** 登记。 */
export const REGISTERED_GENERATED = ["scripts/data/wenmo-tables.ts"] as const;

/**
 * 产物到生成器的映射，与上方清单同源派生，不手抄第二份。
 * 以斜杠结尾的键是目录前缀（notes 分区整体由 notes 导出器产出）。
 */
export const GENERATOR_OF: Readonly<Record<string, string>> = Object.freeze({
	...Object.fromEntries(MANUAL_MANAGED_PATHS.map(p => [p, "tools/db/export-manual.ts"])),
	...Object.fromEntries(TIANJI_MANAGED_PATHS.map(p => [p, "tools/corpus/import-tianji.ts"])),
	...Object.fromEntries(
		NOTES_MANAGED_METHOD_FILES.map(f => [`notes/60-方法/${f}`, "tools/notes/export-notes.ts"])
	),
	...Object.fromEntries(
		NOTES_MANAGED_DIRS.map(d => [`notes/${d}/`, "tools/notes/export-notes.ts"])
	),
});

/**
 * 查产物对应的生成器路径。
 *
 * @param path - 产物相对仓库根的路径
 * @returns 生成器路径；无映射时返回 undefined
 */
export function generatorOf(path: string): string | undefined {
	const exact = GENERATOR_OF[path];
	if (exact) return exact;
	const prefix = Object.keys(GENERATOR_OF).find(k => k.endsWith("/") && path.startsWith(k));
	return prefix ? GENERATOR_OF[prefix] : undefined;
}
