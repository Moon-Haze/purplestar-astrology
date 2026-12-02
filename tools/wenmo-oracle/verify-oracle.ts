/** @file 文墨天机原版预言机 1,000 例批量生成与 TS 排盘库 1:1 逐字段对拍脚本。 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Solar } from "lunar-typescript";
import { paipan, DI_ZHI, TIAN_GAN, type SiHuaKind } from "../../scripts/wenmo-pan/index";

/** 预言机输入条目。 */
interface OracleCaseInput {
	id: string;
	year: number;
	month: number;
	day: number;
	hour: number;
	hourIndex: number;
	gender: "male" | "female";
	sex: 1 | 2;
	lunarMonth: number;
	lunarMonthRaw: number;
	lunarDay: number;
	isLeap: boolean;
	yearGan: number;
	yearZhi: number;
	bz: number[];
}

/** 预言机输出单星条目。 */
interface OracleStar {
	id: number;
	name: string;
	brightnessLevel: number;
	brightness: string;
	natalSiHua: string;
}

/** 预言机输出单宫条目。 */
interface OraclePalace {
	branch: number;
	stem: number;
	label: string;
	isShenGong: boolean;
	daXian: string;
	xiaoXian: string;
	suiQian: string;
	jiangQian: string;
	changSheng: string;
	boShi: string;
	majorStars: OracleStar[];
	auxStars: OracleStar[];
	minorStars: OracleStar[];
}

/** 预言机输出整盘条目。 */
interface OracleChart {
	id: string;
	mingGong: number;
	shenGong: number;
	wuXingJu: number;
	mingZhu: string;
	shenZhu: string;
	douJun: number;
	palaces: OraclePalace[];
	aiText?: string;
}

const HOUR_TO_ZHI = [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 0];
const SHICHEN_TO_HOUR = [0, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23];
const SIHUA_CN: Record<SiHuaKind, string> = { lu: "禄", quan: "权", ke: "科", ji: "忌" };

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(THIS_DIR, "../..");
const RUNTIME_DIR = path.join(REPO_ROOT, ".wenmo-oracle");

/** 构造 1,000 例测试集（16 基准 + 984 网格覆盖 1950–2026）。
 * @returns 1,000 条预言机输入。
 */
function buildBatchInputs(): OracleCaseInput[] {
	const benchPath = path.join(RUNTIME_DIR, "benchmark-samples.json");
	const rawBench = fs.existsSync(benchPath)
		? (JSON.parse(fs.readFileSync(benchPath, "utf8")) as Array<{
				sample_id: number;
				year: number;
				month: number;
				day: number;
				hour: number;
				gender: "male" | "female";
			}>)
		: [];
	const seeds = rawBench.map(s => ({
		id: String(s.sample_id),
		year: s.year,
		month: s.month,
		day: s.day,
		hourIndex: s.hour,
		gender: s.gender,
	}));
	const gridCount = 1000 - seeds.length;
	for (let i = 0; i < gridCount; i++) {
		seeds.push({
			id: `grid-${i}`,
			year: 1950 + (i % 77),
			month: ((i * 5) % 12) + 1,
			day: ((i * 13) % 28) + 1,
			hourIndex: i % 13,
			gender: i % 2 === 0 ? "male" : "female",
		});
	}

	return seeds.map(c => {
		const hr = SHICHEN_TO_HOUR[c.hourIndex];
		const isLateZi = hr === 23;
		const ms =
			Date.UTC(c.year, c.month - 1, c.day, isLateZi ? 0 : hr, 0, 0) +
			(isLateZi ? 86_400_000 : 0);
		const dt = new Date(ms);
		const solar = Solar.fromYmdHms(
			dt.getUTCFullYear(),
			dt.getUTCMonth() + 1,
			dt.getUTCDate(),
			isLateZi ? 0 : hr,
			0,
			0
		);
		const lunar = solar.getLunar();
		const signedM = lunar.getMonth();
		const isLeap = signedM < 0;
		const rawM = Math.abs(signedM);
		const lDay = lunar.getDay();
		const lMonth = isLeap && lDay > 15 ? (rawM % 12) + 1 : rawM;
		const ygz = lunar.getYearInGanZhi();
		const mgz = lunar.getMonthInGanZhi();
		const dgz = lunar.getDayInGanZhi();
		const yG = TIAN_GAN.indexOf(ygz[0] as (typeof TIAN_GAN)[number]) + 1;
		const yZ = DI_ZHI.indexOf(ygz[1] as (typeof DI_ZHI)[number]) + 1;
		const mG = TIAN_GAN.indexOf(mgz[0] as (typeof TIAN_GAN)[number]) + 1;
		const mZ = DI_ZHI.indexOf(mgz[1] as (typeof DI_ZHI)[number]) + 1;
		const dG = TIAN_GAN.indexOf(dgz[0] as (typeof TIAN_GAN)[number]) + 1;
		const dZ = DI_ZHI.indexOf(dgz[1] as (typeof DI_ZHI)[number]) + 1;
		const hZ = HOUR_TO_ZHI[hr] + 1;
		const hG = ((((dG - 1) % 5) * 2 + (hZ - 1)) % 10) + 1;
		return {
			id: c.id,
			year: c.year,
			month: c.month,
			day: c.day,
			hour: hr,
			hourIndex: c.hourIndex,
			gender: c.gender,
			sex: c.gender === "male" ? 1 : 2,
			lunarMonth: lMonth,
			lunarMonthRaw: rawM,
			lunarDay: lDay,
			isLeap,
			yearGan: yG,
			yearZhi: yZ,
			bz: [yG, yZ, mG, mZ, dG, dZ, hG, hZ],
		};
	});
}

function main(): void {
	const skipRun = process.argv.includes("--no-run");
	const inPath = path.join(RUNTIME_DIR, "batch-in.json");
	const outPath = path.join(RUNTIME_DIR, "batch-out.json");

	let inputs: OracleCaseInput[];
	if (!skipRun) {
		inputs = buildBatchInputs();
		fs.writeFileSync(inPath, JSON.stringify(inputs));
		execFileSync("bash", [path.join(THIS_DIR, "run-oracle.sh")], { stdio: "inherit" });
	} else {
		inputs = JSON.parse(fs.readFileSync(inPath, "utf8")) as OracleCaseInput[];
	}

	const oracle = JSON.parse(fs.readFileSync(outPath, "utf8")) as OracleChart[];
	let exactAll = 0;
	let exactIgnoringDijiBug = 0;
	const diffs = new Map<string, number>();
	const diffEx = new Map<string, string>();
	const rec = (k: string, ex: string) => {
		diffs.set(k, (diffs.get(k) ?? 0) + 1);
		if (!diffEx.has(k)) {
			diffEx.set(k, ex);
		}
	};

	for (let i = 0; i < inputs.length; i++) {
		const inp = inputs[i];
		const o = oracle[i];
		const ts = paipan({
			year: inp.year,
			month: inp.month,
			day: inp.day,
			hour: inp.hour,
			gender: inp.gender,
		});
		let ok = true;
		let okNoDiji = true;
		const chk = (f: string, a: unknown, b: unknown, nonDiji = true) => {
			if (a !== b) {
				ok = false;
				if (nonDiji) {
					okNoDiji = false;
				}
				rec(f, `id=${inp.id} o=${JSON.stringify(a)} ts=${JSON.stringify(b)}`);
			}
		};

		chk("mingGong", o.mingGong, ts.mingGong);
		chk("shenGong", o.shenGong, ts.shenGong);
		chk("wuXingJu", o.wuXingJu, ts.wuXingJu);
		chk("mingZhu", o.mingZhu, ts.mingZhu);
		chk("shenZhu", o.shenZhu, ts.shenZhu);
		chk("douJun", o.douJun, ts.ziNianDouJun);

		for (let b = 0; b < 12; b++) {
			const op = o.palaces[b];
			const tp = ts.palaces[b];
			chk("stem", op.stem, tp.stem);
			chk("label", op.label, tp.label);
			chk("isSG", op.isShenGong, tp.isShenGong);
			chk("daXian", op.daXian, `${tp.daXianStart} ~ ${tp.daXianEnd}`);
			chk("xiaoXian", op.xiaoXian, `小限: ${tp.xiaoXianAges.join(",")}`);
			chk("suiQian", op.suiQian, tp.suiQian);
			chk("jiangQian", op.jiangQian.replace("將", "将"), tp.jiangQian);
			chk("changSheng", op.changSheng, tp.changSheng);
			chk("boShi", op.boShi, tp.boShi);

			const groups = [
				["major", op.majorStars, tp.stars.filter(s => s.category === "major")],
				["aux", op.auxStars, tp.stars.filter(s => s.category === "auxiliary")],
				["minor", op.minorStars, tp.stars.filter(s => s.category === "minor")],
			] as const;

			for (const [cat, oArr, tArr] of groups) {
				const oSet = new Map<string, OracleStar[]>();
				const tSet = new Map<string, typeof tArr>();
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
					} else {
						const os = oa
							.map(x => `${x.brightnessLevel}:${x.brightness}:${x.natalSiHua}`)
							.sort()
							.join(",");
						const tss = ta
							.map(
								x =>
									`${x.brightnessLevel}:${x.brightness}:${x.natalSiHua ? SIHUA_CN[x.natalSiHua] : ""}`
							)
							.sort()
							.join(",");
						if (os !== tss) {
							const isDijiBug =
								k === "28:地劫" &&
								b === 11 &&
								inp.bz[7] === 1 &&
								oa[0].brightnessLevel === 0;
							chk(`attr.${cat}.${k}`, os, tss, !isDijiBug);
						}
					}
				}
			}
		}

		if (ok) {
			exactAll++;
		}
		if (okNoDiji) {
			exactIgnoringDijiBug++;
		}
	}

	console.log(`=== 文墨原版预言机 1:1 逐字段对拍 (${inputs.length} 例) ===`);
	console.log(`星曜落宫总计: ${inputs.length * 70}`);
	console.log(`逐字一致: ${exactAll}/${inputs.length}`);
	console.log(
		`排除文墨子时地劫 SB[28][0] 越界 bug 后一致: ${exactIgnoringDijiBug}/${inputs.length}`
	);
	for (const [k, cnt] of [...diffs.entries()].sort((a, b) => b[1] - a[1])) {
		console.log(`  [${cnt}x] ${k} -> ${diffEx.get(k)}`);
	}
	if (exactIgnoringDijiBug !== inputs.length) {
		process.exit(1);
	}
}

main();
