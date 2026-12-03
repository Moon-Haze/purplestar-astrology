/**
 * @file 文墨原版引擎全量 1:1 对拍——db/wenmo-dataset 双 Parquet vs scripts/wenmo-pan 逐字段重排。
 *
 * 用法（仓库根）：
 *   npx tsx tools/wenmo-oracle/verify-oracle-full.ts --start 1 --end 60000 --out /tmp/diff-1.json
 *   （主控按 sample_id 区间分片并行调用；单进程跑完打印汇总并写差异 JSON）
 *
 * 对拍口径与 tools/wenmo-oracle/verify-oracle.ts 一致：
 *   - 盘面锚点 6 项 + 十二宫基础 5 项 + 四组十二神 + 70 星落宫/亮度/生年四化
 *   - 已知文墨 bug 豁免：子时地劫查 SB[28][0]=0 无亮度（ts 正确给旺）
 *   - 范围外字段：文墨侧 laiYin 由同公式重算比对；离心/向心自化两侧皆空不比
 */
import { DuckDBInstance } from "@duckdb/node-api";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { paipan, DI_ZHI, TIAN_GAN, type SiHuaKind } from "../../scripts/wenmo-pan/index";

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(THIS_DIR, "../..");
const WENMO_DS = path.join(REPO_ROOT, "db/wenmo-dataset");
const SRC_SAMPLES = path.join(REPO_ROOT, "db/dataset/samples.parquet");

const SIHUA_CN: Record<SiHuaKind, string> = { lu: "禄", quan: "权", ke: "科", ji: "忌" };

/** 命令行区间：--start / --end（sample_id 闭区间）/ --out（差异 JSON 输出路径）。 */
function parseRange(argv: string[]): { start: number; end: number; out: string } {
	let start = 1;
	let end = 674_976;
	let out = "";
	for (let i = 0; i < argv.length; i++) {
		if (argv[i] === "--start") {
			start = Number(argv[++i]);
		} else if (argv[i] === "--end") {
			end = Number(argv[++i]);
		} else if (argv[i] === "--out") {
			out = argv[++i];
		}
	}
	if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start) {
		throw new Error(`区间不合法：--start ${start} --end ${end}`);
	}
	return { start, end, out };
}

/** 解析文墨星曜串 `id:name:brightness:sihua:lixin:xiangxin`（逗号分隔多条）。 */
function parseStars(raw: string): Array<{
	id: number;
	name: string;
	br: string;
	sh: string;
	lx: string;
	xx: string;
}> {
	if (!raw) {return [];}
	return raw.split(",").map(part => {
		const [id, name, br, sh, lx, xx] = part.split(":");
		return {
			id: Number(id),
			name: name ?? "",
			br: br ?? "",
			sh: sh ?? "",
			lx: lx ?? "",
			xx: xx ?? "",
		};
	});
}

/** 与 verify-oracle.ts 同构的差异记录器。 */
class DiffRecorder {
	/** 每类差异计数。 */
	readonly counts = new Map<string, number>();
	/** 每类差异首例。 */
	readonly examples = new Map<string, string>();
	/** 差异总次数。 */
	total = 0;

	add(key: string, example: string): void {
		this.total++;
		this.counts.set(key, (this.counts.get(key) ?? 0) + 1);
		if (!this.examples.has(key)) {
			this.examples.set(key, example);
		}
	}
}

async function main(): Promise<void> {
	const { start, end, out } = parseRange(process.argv.slice(2));
	const instance = await DuckDBInstance.create(":memory:");
	const conn = await instance.connect();

	// 生辰（源库）+ 文墨原版锚点（命宫/身宫/局/紫微/命主/身主/斗君/四化）一批读入
	const sampleRows = await conn.runAndReadAll(
		`SELECT sample_id, year, month, day, hour, gender
		 FROM '${SRC_SAMPLES}' WHERE sample_id BETWEEN ${start} AND ${end} ORDER BY sample_id`
	);
	const sampleRowsArr = sampleRows.getRowObjectsJson();

	const oracleSampleRows = await conn.runAndReadAll(
		`SELECT sample_id, ming_gong_branch, shen_gong_branch, wuxing_ju, ziwei_pos,
		        ming_zhu, shen_zhu, zi_nian_dou_jun,
		        sihua_lu_star, sihua_quan_star, sihua_ke_star, sihua_ji_star,
		        sihua_lu_palace, sihua_quan_palace, sihua_ke_palace, sihua_ji_palace
		 FROM '${WENMO_DS}/wenmo_samples.parquet'
		 WHERE sample_id BETWEEN ${start} AND ${end} ORDER BY sample_id`
	);
	const oracleSampleArr = oracleSampleRows.getRowObjectsJson();

	const palaceRows = await conn.runAndReadAll(
		`SELECT sample_id, branch, stem, palace_name, is_shen_gong, is_lai_yin,
		        daxian_range, xiaoxian_ages, sui_qian, jiang_qian, chang_sheng, bo_shi,
		        major_stars, aux_stars, minor_stars
		 FROM '${WENMO_DS}/wenmo_palaces.parquet'
		 WHERE sample_id BETWEEN ${start} AND ${end} ORDER BY sample_id, branch`
	);
	const palaceArr = palaceRows.getRowObjectsJson();

	if (sampleRowsArr.length !== oracleSampleArr.length) {
		console.error(`基准行数不匹配：src=${sampleRowsArr.length} wenmo=${oracleSampleArr.length}`);
		process.exit(3);
	}

	const diffs = new DiffRecorder();
	let exactAll = 0;
	let exactNoDiji = 0;
	let knownZiHuaStars = 0;
	let processed = 0;

	// 宫位行按 sample_id 分组（已按 sample_id, branch 排序）
	const palaceGroups = new Map<string, Record<string, unknown>[]>();
	for (const row of palaceArr) {
		const sid = String(row.sample_id);
		const arr = palaceGroups.get(sid);
		if (arr) {
			arr.push(row);
		} else {
			palaceGroups.set(sid, [row]);
		}
	}

	const toStr = (v: unknown): string => (v === null || v === undefined ? "" : String(v));
	const toInt = (v: unknown): number => Number(v);

	for (let i = 0; i < sampleRowsArr.length; i++) {
		const src = sampleRowsArr[i];
		const os = oracleSampleArr[i];
		const sid = toInt(src.sample_id);
		const year = toInt(src.year);
		const month = toInt(src.month);
		const day = toInt(src.day);
		const hourIndex = toInt(src.hour); // 0..11 时辰序
		const hour = hourIndex === 0 ? 0 : hourIndex * 2 - 1; // 钟表小时
		const gender = toStr(src.gender) === "male" ? "male" : "female";

		const ts = paipan({ year, month, day, hour, gender });

		let ok = true;
		let okNoDiji = true;
		const chk = (f: string, a: unknown, b: unknown, nonDiji = true): void => {
			if (a !== b) {
				ok = false;
				if (nonDiji) {
					okNoDiji = false;
				}
				diffs.add(
					f,
					`id=${sid}(${year}-${month}-${day} h=${hourIndex} ${gender}) ` +
						`o=${JSON.stringify(a)} ts=${JSON.stringify(b)}`
				);
			}
		};

		// 盘面锚点（BatchOracle 序列化时已统一 0-based）
		chk("mingGong", toInt(os.ming_gong_branch), ts.mingGong);
		chk("shenGong", toInt(os.shen_gong_branch), ts.shenGong);
		chk("wuXingJu", toInt(os.wuxing_ju), ts.wuXingJu);
		chk("ziweiPos", toInt(os.ziwei_pos), ts.ziweiPalace);
		chk("mingZhu", toStr(os.ming_zhu), ts.mingZhu);
		chk("shenZhu", toStr(os.shen_zhu), ts.shenZhu);
		chk("douJun", toInt(os.zi_nian_dou_jun), ts.ziNianDouJun);

		// 生年四化（星名与落宫名）
		const lu = ts.siHua.lu;
		chk("sihua.lu.star", toStr(os.sihua_lu_star), lu.starName);
		chk("sihua.lu.palace", toStr(os.sihua_lu_palace), ts.palaces[lu.palace].label);
		const quan = ts.siHua.quan;
		chk("sihua.quan.star", toStr(os.sihua_quan_star), quan.starName);
		chk("sihua.quan.palace", toStr(os.sihua_quan_palace), ts.palaces[quan.palace].label);
		const ke = ts.siHua.ke;
		chk("sihua.ke.star", toStr(os.sihua_ke_star), ke.starName);
		chk("sihua.ke.palace", toStr(os.sihua_ke_palace), ts.palaces[ke.palace].label);
		const ji = ts.siHua.ji;
		chk("sihua.ji.star", toStr(os.sihua_ji_star), ji.starName);
		chk("sihua.ji.palace", toStr(os.sihua_ji_palace), ts.palaces[ji.palace].label);

		// 十二宫
		const gRows = palaceGroups.get(String(sid)) ?? [];
		if (gRows.length !== 12) {
			chk("palaceRows", gRows.length, 12);
			continue;
		}
		const siHuaTag: Record<SiHuaKind, string> = { lu: "禄", quan: "权", ke: "科", ji: "忌" };

		for (const g of gRows) {
			const branch = toInt(g.branch); // 0..11
			const tp = ts.palaces[branch];
			chk("stem", toInt(g.stem), tp.stem);
			chk("label", toStr(g.palace_name), tp.label);
			chk("isSG", Boolean(g.is_shen_gong), tp.isShenGong);
			// 来因宫：同 PC 公式（宫支非子寅 且 宫干 == 年干）
			const laiYin = Boolean(g.is_lai_yin);
			const laiYinTs =
				branch !== 0 && branch !== 1 && tp.stem === ts.yearGan;
			chk("laiYin", laiYin, laiYinTs);
			chk("daXian", toStr(g.daxian_range), `${tp.daXianStart} ~ ${tp.daXianEnd}`);
			chk("xiaoXian", toStr(g.xiaoxian_ages), tp.xiaoXianAges.join(","));
			chk("suiQian", toStr(g.sui_qian), tp.suiQian);
			chk("jiangQian", toStr(g.jiang_qian), tp.jiangQian);
			chk("changSheng", toStr(g.chang_sheng), tp.changSheng);
			chk("boShi", toStr(g.bo_shi), tp.boShi);

			// 三类星：文墨串解析 vs 复刻对象（按 id:name 对齐后比亮度/生年四化）
			const groups = [
				["major", parseStars(toStr(g.major_stars)), tp.stars.filter(s => s.category === "major")],
				["aux", parseStars(toStr(g.aux_stars)), tp.stars.filter(s => s.category === "auxiliary")],
				["minor", parseStars(toStr(g.minor_stars)), tp.stars.filter(s => s.category === "minor")],
			] as const;
			for (const [cat, oArr, tArr] of groups) {
				const oSet = new Map<string, (typeof oArr)[number][]>();
				const tSet = new Map<string, (typeof tArr)[number][]>();
				for (const s of oArr) {
					const k = `${s.id}:${s.name}`;
					oSet.set(k, [...(oSet.get(k) ?? []), s]);
				}
				for (const s of tArr) {
					const k = `${s.id}:${s.name}`;
					tSet.set(k, [...(tSet.get(k) ?? []), s]);
				}
				for (const k of new Set([...oSet.keys(), ...tSet.keys()])) {
					const oa = oSet.get(k) ?? [];
					const ta = tSet.get(k) ?? [];
					if (oa.length !== ta.length) {
						chk(`pos.${cat}.${k}`, oa.length, ta.length);
						continue;
					}
					const osSig = oa
						.map(x => `${x.br}${x.sh}`)
						.sort()
						.join(",");
					const tsSig = ta
						.map(
							x =>
								`${x.brightness}${x.natalSiHua ? siHuaTag[x.natalSiHua] : ""}`
						)
						.sort()
						.join(",");
					if (osSig !== tsSig) {
						const isDijiBug =
							k === "28:地劫" &&
							branch === 11 &&
							toInt(src.hour) === 0 &&
							oa[0].br === "";
						chk(`attr.${cat}.${k}`, osSig, tsSig, !isDijiBug);
					}
					// 离心/向心自化：文墨引擎内嵌计算（docs/wenmo/laiyin-selfmutagen.md），本仓纪律禁用不计差异，
					// 仅统计「文墨有而复刻刻意不算」的自化标记颗数
					const hasZiHua = oa.some(x => x.lx !== "" || x.xx !== "");
					if (hasZiHua) {
						knownZiHuaStars += oa.length;
					}
				}
			}
		}

		if (ok) {
			exactAll++;
		}
		if (okNoDiji) {
			exactNoDiji++;
		}
		processed++;
		if (processed % 25_000 === 0) {
			console.error(`进度 ${processed}/${sampleRowsArr.length}`);
		}
	}

	console.log(
		`=== 全量 1:1 对拍（sample_id ${start}..${end}，共 ${processed} 例）===\n` +
			`星曜落宫总计: ${processed * 70}\n` +
			`逐字一致: ${exactAll}/${processed}\n` +
			`排除已知文墨口径外项后一致: ${exactNoDiji}/${processed}\n` +
			`（子时地劫 SB[28][0] bug 例数见 attr.aux.28:地劫；宫干自化标记 ${knownZiHuaStars} 颗为本仓纪律禁用项，跳过比对）\n` +
			`差异总数: ${diffs.total}`
	);
	for (const [k, cnt] of [...diffs.counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20)) {
		console.log(`  [${cnt}x] ${k} -> ${diffs.examples.get(k)}`);
	}
	if (out) {
		fs.mkdirSync(path.dirname(out), { recursive: true });
		fs.writeFileSync(
			out,
			JSON.stringify(
				{
					range: { start, end },
					processed,
					exactAll,
					exactNoDiji,
					totalDiffs: diffs.total,
					knownZiHuaStars,
					dijiBugSamples: diffs.counts.get("attr.aux.28:地劫") ?? 0,
					counts: Object.fromEntries(diffs.counts),
					examples: Object.fromEntries(diffs.examples),
				},
				null,
				2
			)
		);
	}
	await conn.closeSync();
	if (exactNoDiji !== processed) {
		process.exitCode = 1;
	}
}

main().catch(e => {
	console.error(e instanceof Error ? e.stack ?? e.message : e);
	process.exit(1);
});
