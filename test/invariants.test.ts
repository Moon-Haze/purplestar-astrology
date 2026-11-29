/**
 * @file 排盘结构、星曜宫位和分析数据表键域的不变量测试。
 */
// ── 层 3：排盘结构不变量 ──
//
// 这些断言**不依赖基准样本的字段值**，而是排盘本身必须满足的结构约束 ——
// 无论 iztro 怎么升级、亮度表怎么改，它们都应当成立。因此这是本套测试里
// 最独立、最能抓住「排出一张坏盘」的一层。
//
// 约束来源：紫微斗数的排盘规则（十四主星必然各安一宫、十二宫必齐、大限十二步等），
// 与 toolkit 的 scripts/audit-samples.ts 所校验的项目一致。
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { astro } from "iztro";

import type { BirthInfo, Palace, ZiweiChart } from "@/types";
import type { BranchedContent } from "@/analysis/data";
import {
	load,
	loadAlgorithm,
	loadData,
	loadPatterns,
	loadRender,
	loadSihua,
} from "./lib/loader.ts";
import { BRANCHES, type BaselineSample } from "./lib/compare.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const samples = readFileSync(resolve(HERE, "fixtures/charts.jsonl"), "utf8")
	.split("\n")
	.filter(Boolean)
	.map(line => JSON.parse(line) as BaselineSample);

const { generateChart } = await loadAlgorithm();
const {
	PALACE_NAMES_ORDER,
	IZTRO_TO_PROJECT_PALACE,
	SI_HUA_TABLE,
	TIANKUI_TABLE,
	STEMS,
	SI_HUA_VARIANTS,
	KUI_YUE_VARIANTS,
	CHANG_SHENG_TABLES,
} = await loadData();
const { detectPatterns, GEJU_NAME_ALIASES } = await loadPatterns();
// 古籍内核在根 `scripts/corpus/`，`@/corpus` 别名可达（与其他内核同一口径）。
// 用到的只是**古籍文本**（格局名词频排版不变量），与排盘内核无关。
const { ALL_BOOKS } = await load<typeof import("@/corpus")>("@/corpus");
const {
	getMutagenByStem,
	getYearStemIndex,
	getYearlyMutagen,
	getMonthlyStemIndex,
	getHourlyStemIndex,
	getDailyStemIndex,
	getEffectiveMonthlyMonth,
	getDaXianMutagen,
} = await loadSihua();
// 文墨亮度表（混合口径的亮度数据源）—— 锚点断言见「文墨亮度表」组。
// 旋钮三件套已退役（change 2026-11-21-brightness-knob-retire）：流派经 wenmoStarBrightness
// 的可选 school 入参表达，缺省 XD2 为内核常量事实。
const { wenmoStarBrightness } =
	await load<typeof import("@/wenmo-brightness")>("@/wenmo-brightness");
const { locateSihua } = await loadRender();
// 查宫单点（按项目口径宫名取宫、取不到即抛）已上移内核 —— 守卫盯的就是生产入口。
const { mustPalaceByName } = await load<typeof import("@/palace-relations")>("@/palace-relations");

const MAJOR_STARS = [
	"紫微",
	"天机",
	"太阳",
	"武曲",
	"天同",
	"廉贞",
	"天府",
	"太阴",
	"贪狼",
	"巨门",
	"天相",
	"天梁",
	"七杀",
	"破军",
];
const LUCKY6 = ["文昌", "文曲", "左辅", "右弼", "天魁", "天钺"];
const SHA6 = ["擎羊", "陀罗", "火星", "铃星", "地空", "地劫"];

type LabeledBirth = Pick<BirthInfo, "year" | "month" | "day" | "timeIndex" | "gender">;
/** 把带标注的出生信息拼成可读的用例名。 */
const label = (b: LabeledBirth): string =>
	`${b.year}-${b.month}-${b.day}/${b.timeIndex}/${b.gender}`;

/** 对每条基准跑一次内核，供下列各 describe 复用。 */
const charts = samples.map(s => ({ birth: s.birthInfo, chart: generateChart({ ...s.birthInfo }) }));

describe("排盘结构不变量", () => {
	it(`样本量充足（${charts.length} 条）`, () => {
		// 基准设计容量 = 抽样方案的年数 × 每年槽位数（build-fixtures 的既定方案：每年 5 槽，
		// 4 常规 + 1 闰月兜底）。重建若有槽位缺失（闰月兜底取不到等），会低于容量而在此暴露
		// ——空转断言随样本面缩水。条数与范围全部从 manifest 自报派生，不写死字面量
		//（旧断言曾钉死 300，基准范围 1950–2026 化后按方案容量推导）。
		const manifest = JSON.parse(
			readFileSync(resolve(HERE, "fixtures/manifest.json"), "utf8")
		) as {
			count: number;
			yearRange: [number, number];
		};
		assert.equal(charts.length, manifest.count, "fixtures 行数应与 manifest 记录一致");
		const span = manifest.yearRange[1] - manifest.yearRange[0] + 1;
		assert.equal(
			charts.length,
			span * 5,
			`样本量应等于抽样方案容量（${span} 年 × 每年 5 槽 = ${span * 5}）`
		);
	});

	describe("十二宫", () => {
		it("恒为 12 宫，且地支 0-11 各出现一次", () => {
			for (const { birth, chart } of charts) {
				assert.equal(chart.palaces.length, 12, label(birth));
				const branches = chart.palaces.map(p => p.branch).sort((a, b) => a - b);
				assert.deepEqual(branches, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], label(birth));
			}
		});

		it("宫名两两不同（十二宫名不重复）", () => {
			for (const { birth, chart } of charts) {
				const names = chart.palaces.map(p => p.name);
				assert.equal(new Set(names).size, 12, label(birth));
			}
		});

		it("命宫与身宫标记与实际宫支一致", () => {
			for (const { birth, chart } of charts) {
				const ming = chart.palaces.filter(p => p.isSoulPalace);
				const shen = chart.palaces.filter(p => p.isBodyPalace);
				assert.equal(ming.length, 1, label(birth));
				assert.equal(shen.length, 1, label(birth));
				assert.equal(ming[0].branch, chart.soulBranch, label(birth));
				assert.equal(shen[0].branch, chart.bodyBranch, label(birth));
				assert.equal(ming[0].name, "命宫", label(birth));
			}
		});

		// ── 宫名口径：两条**不读映射表**的独立预言机 ──
		//
		// 背景：algorithm.ts 把 iztro 的宫名翻成项目口径（倪师《天纪》体系，见
		// constants.ts 的 IZTRO_TO_PROJECT_PALACE）。同一张表也被 test/lib/compare.ts
		// 用来翻译基准样本 —— 于是「表被写错」会让两边**一起**错、层 1 照旧全绿。
		// 这与 test/README.md 记录的 02 号历史事故（比对器与内核同源同错、341 项全绿）
		// 是同一个形状，必须用另一条计算路径堵上。
		//
		// 下面两条各走一条路径，且都不读那张映射表：一条连 iztro（外部词源），
		// 一条只做位置算术（不依赖 iztro，换代后仍有效）。
		describe("宫名口径（独立预言机）", () => {
			it("映射表的值集合与 PALACE_NAMES_ORDER 同集合", () => {
				const values = Object.values(IZTRO_TO_PROJECT_PALACE);
				assert.equal(
					new Set(values).size,
					12,
					"映射表的值有重复（两宫会被翻成同一个名字）"
				);
				assert.deepEqual(
					[...values].sort(),
					[...PALACE_NAMES_ORDER].sort(),
					"映射表与 PALACE_NAMES_ORDER 不是同集合"
				);
			});

			it("宫名 = iztro 原始名按独立规则改写（iztro 直连，不读映射表）", () => {
				// 期望值由 **iztro 自己返回的字符串** + 这里独立写出的改写规则算出，
				// 既不看 IZTRO_TO_PROJECT_PALACE，也不看 PALACE_NAMES_ORDER。
				// 映射表里任何一处置换（如「仆役」↔「夫妻」）都会在这里变红。
				// 宫名映射与具体盘无关，故抽样即可（每 20 条取 1）。
				/** 把 d.ts 里未声明的类型名替换成 any，供桩源码注入用。 */
				const rewrite = (n: string): string =>
					n === "仆役" ? "交友宫" : n === "命宫" ? "命宫" : `${n}宫`;
				/** 数字补零到两位。 */
				const pad2 = (n: number): string => String(n).padStart(2, "0");
				const seen = new Set<string>();

				for (const { birth, chart } of charts.filter((_, i) => i % 20 === 0)) {
					const astrolabe = astro.bySolar(
						`${birth.year}-${pad2(birth.month)}-${pad2(birth.day)}`,
						birth.timeIndex,
						birth.gender === "male" ? "男" : "女",
						true,
						"zh-CN"
					);
					for (const ip of astrolabe.palaces) {
						const b = BRANCHES.indexOf(ip.earthlyBranch);
						const ours = chart.palaces.find(p => p.branch === b);
						assert.ok(ours, `${label(birth)}：找不到地支 ${ip.earthlyBranch} 的宫`);
						assert.equal(
							ours.name,
							rewrite(ip.name),
							`${label(birth)}：iztro 的「${ip.name}」应改写为「${rewrite(ip.name)}」`
						);
						seen.add(ip.name);
					}
				}
				assert.equal(seen.size, 12, `只覆盖到 ${seen.size} 种 iztro 宫名，应覆盖全 12 种`);
			});

			it("宫名与「相对命宫的逆行偏移」一致（位置算术，不依赖 iztro）", () => {
				// 十二宫由命宫**逆行**排布：兄弟宫在命宫地支 −1，夫妻 −2，…，父母 +1。
				// （方向已用基准样本实测确认，别想当然写成顺行。）
				// 期望序列取自 PALACE_NAMES_ORDER —— **有序数组**，与映射表那张**无序词典**
				// 是两种不同形式的表示，改错一个不会连带另一个。
				for (const { birth, chart } of charts) {
					for (const p of chart.palaces) {
						const k = (chart.soulBranch - p.branch + 12) % 12;
						assert.equal(
							p.name,
							PALACE_NAMES_ORDER[k],
							`${label(birth)}：${BRANCHES[p.branch]}宫在偏移 ${k}，应为 ${PALACE_NAMES_ORDER[k]}`
						);
					}
				}
			});
		});
	});

	describe("星曜", () => {
		it("十四主星每颗恰好出现一次", () => {
			for (const { birth, chart } of charts) {
				const names = chart.palaces.flatMap(p => p.stars).map(s => s.name);
				for (const star of MAJOR_STARS) {
					assert.equal(
						names.filter(n => n === star).length,
						1,
						`${label(birth)}：${star} 应恰好出现 1 次`
					);
				}
			}
		});

		it("六吉星（昌曲辅弼魁钺）各恰好出现一次", () => {
			for (const { birth, chart } of charts) {
				const names = chart.palaces.flatMap(p => p.stars).map(s => s.name);
				for (const star of LUCKY6) {
					assert.equal(
						names.filter(n => n === star).length,
						1,
						`${label(birth)}：${star}`
					);
				}
			}
		});

		it("六煞星（羊陀火铃空劫）各恰好出现一次", () => {
			for (const { birth, chart } of charts) {
				const names = chart.palaces.flatMap(p => p.stars).map(s => s.name);
				for (const star of SHA6) {
					assert.equal(
						names.filter(n => n === star).length,
						1,
						`${label(birth)}：${star}`
					);
				}
			}
		});

		it("禄存与天马各恰好出现一次", () => {
			for (const { birth, chart } of charts) {
				const names = chart.palaces.flatMap(p => p.stars).map(s => s.name);
				assert.equal(names.filter(n => n === "禄存").length, 1, label(birth));
				assert.equal(names.filter(n => n === "天马").length, 1, label(birth));
			}
		});

		it("星曜 type 与 brightness 取值合法", () => {
			const TYPES = new Set(["major", "minor", "soft", "tough"]);
			const BRIGHT = new Set(["bright", "normal", "dim"]);
			for (const { birth, chart } of charts) {
				for (const p of chart.palaces) {
					for (const s of p.stars) {
						assert.ok(
							TYPES.has(s.type),
							`${label(birth)}：${s.name} 的 type=${s.type} 非法`
						);
						// brightness 是内核 mapBrightness 归并过的三档（类型上无 ""——空串形态
						// 只存在于基准样本一侧，见 lib/compare.ts 的归一化），此处无须再防。
						if (s.brightness !== undefined) {
							assert.ok(
								BRIGHT.has(s.brightness),
								`${label(birth)}：${s.name} 的 brightness=${s.brightness} 非法`
							);
						}
					}
				}
			}
		});

		it("主星必有 type=major，且主星带庙旺利陷", () => {
			for (const { birth, chart } of charts) {
				for (const p of chart.palaces) {
					for (const s of p.stars) {
						if (MAJOR_STARS.includes(s.name)) {
							assert.equal(s.type, "major", `${label(birth)}：${s.name}`);
							assert.ok(
								s.brightness === "bright" ||
									s.brightness === "normal" ||
									s.brightness === "dim",
								`${label(birth)}：${s.name} 缺庙旺利陷`
							);
						}
					}
				}
			}
		});
	});

	describe("五行局与紫微位", () => {
		it("五行局取值在 2-6 之间且名称与数字对应", () => {
			const NAMES: Record<number, string> = {
				2: "水二局",
				3: "木三局",
				4: "金四局",
				5: "土五局",
				6: "火六局",
			};
			for (const { birth, chart } of charts) {
				assert.ok(
					[2, 3, 4, 5, 6].includes(chart.fiveElementsClass),
					`${label(birth)}：fiveElementsClass=${chart.fiveElementsClass}`
				);
				assert.equal(
					chart.fiveElementsClassName,
					NAMES[chart.fiveElementsClass],
					label(birth)
				);
			}
		});

		it("紫微位落在合法宫支内", () => {
			for (const { birth, chart } of charts) {
				assert.ok(
					chart.ziweiPos >= 0 && chart.ziweiPos <= 11,
					`${label(birth)}：ziweiPos=${chart.ziweiPos}`
				);
			}
		});
	});

	describe("大限", () => {
		it("恒为 12 步，覆盖 12 个不同宫支", () => {
			for (const { birth, chart } of charts) {
				assert.equal(chart.decadals.length, 12, label(birth));
				assert.equal(
					new Set(chart.decadals.map(d => d.palaceBranch)).size,
					12,
					label(birth)
				);
			}
		});

		it("年龄区间连续：每步 10 年且首尾相接", () => {
			for (const { birth, chart } of charts) {
				const dx = [...chart.decadals].sort((a, b) => a.startAge - b.startAge);
				for (let i = 0; i < dx.length - 1; i++) {
					assert.equal(
						dx[i].endAge - dx[i].startAge,
						9,
						`${label(birth)}：第 ${i} 步跨度应为 10 年（含首尾）`
					);
					assert.equal(
						dx[i + 1].startAge,
						dx[i].endAge + 1,
						`${label(birth)}：第 ${i} 步与第 ${i + 1} 步应相接`
					);
				}
			}
		});

		it("宫位的 decadalRange 与该宫大限区间一致", () => {
			for (const { birth, chart } of charts) {
				for (const p of chart.palaces) {
					const dx = chart.decadals.find(d => d.palaceBranch === p.branch);
					if (!dx || !p.decadalRange) {
						continue;
					}
					assert.deepEqual(
						p.decadalRange,
						[dx.startAge, dx.endAge],
						`${label(birth)}：${p.name} 的 decadalRange`
					);
				}
			}
		});

		// ── 唯一一条用**外部预言机**核对「当前走哪一步大限」的断言 ──
		//
		// 上面三条只证明大限表**结构**自洽（12 步、首尾相接、宫位对得上），
		// 完全没有回答「此刻该走哪一步」—— 这正是曾经出错的地方：
		//
		//   algorithm.ts 曾写 `currentAge = new Date().getFullYear() - year`（**周岁**），
		//   而 decadalRange / decadals[].startAge 是**虚岁**（iztro 的 decadal.range，
		//   以正月初一为界）。两者域不同、公式却同形，于是 currentAge 恒偏 1~2 岁。
		//   更糟的是当时的比对器（lib/compare.ts 的 expectedAge）照抄了同一个公式，
		//   内核算错、测试跟着错，341 项全绿 —— 同源同错，bug 因此长期潜伏。
		//
		// 所以这条断言刻意**不复用内核与比对器的任何公式**，改用 iztro 自己的
		// `horoscope()`：用第三方实现的 `age.nominalAge` 与各宫 `decadal.range` 作真值。
		// 内核若再退回周岁、或换了别的口径，这里立刻变红。
		it("currentAge 与大限宫位对齐 iztro 的 horoscope()（外部预言机）", () => {
			const now = new Date();
			/** 数字补零到两位，用于拼日期串。 */
			const pad2 = (n: number): string => String(n).padStart(2, "0");
			let decadal = 0;
			let childhood = 0;

			/**
			 * 用 iztro 独立核对一张盘，返回它落在「已起运」还是「童限」。
			 *
			 * `ready` 供调用方传入**已经排好的盘**：主循环那 77 条样本在模块加载时
			 * 就由 `charts`（第 45 行）排过一次，这里再排一遍纯属重复，约占本用例一半
			 * 耗时。省略 `ready` 则照常现排 —— `recent` 那 12 条盘不在 `charts` 里，走这条。
			 *
			 * 复用不改变断言语义：`generateChart` 对同一 `birthInfo` 是确定性的，
			 * `charts` 与本用例用的是同一份 `birthInfo`。唯一理论差异是 `currentAge`
			 * 依赖「此刻」，若模块加载与用例执行跨了**年份**边界会不一致 ——
			 * 两者相隔仅数秒，跨年概率可忽略。
			 */
			const check = (birth: LabeledBirth, ready?: ZiweiChart): "decadal" | "childhood" => {
				const chart = ready ?? generateChart({ ...birth });
				const tag = label(birth);
				const astrolabe = astro.bySolar(
					`${birth.year}-${pad2(birth.month)}-${pad2(birth.day)}`,
					birth.timeIndex,
					birth.gender === "male" ? "男" : "女",
					true,
					"zh-CN"
				);
				const h = astrolabe.horoscope(now);

				// 真值 1：虚岁
				assert.equal(
					chart.currentAge,
					h.age.nominalAge,
					`${tag}：currentAge 应为 iztro 的虚岁`
				);

				// 真值 2：哪个宫的大限区间含此虚岁（一个都找不到 = 尚未起运）
				const truth = astrolabe.palaces.find(
					p =>
						p.decadal &&
						h.age.nominalAge >= p.decadal.range[0] &&
						h.age.nominalAge <= p.decadal.range[1]
				);
				const marked = chart.palaces.filter(p => p.isCurrentDecadal);

				if (!truth) {
					assert.equal(
						chart.currentDecadalIndex,
						-1,
						`${tag}：未起运时 currentDecadalIndex 应为 -1`
					);
					assert.equal(marked.length, 0, `${tag}：未起运时不应标记 isCurrentDecadal`);
					return "childhood";
				}

				const dx = chart.decadals[chart.currentDecadalIndex];
				assert.ok(
					dx,
					`${tag}：currentDecadalIndex=${chart.currentDecadalIndex} 越界或为 -1`
				);
				assert.deepEqual(
					[dx.startAge, dx.endAge],
					truth.decadal!.range,
					`${tag}：当前大限的年龄区间`
				);
				assert.equal(
					BRANCHES[dx.palaceBranch],
					truth.earthlyBranch,
					`${tag}：当前大限所在宫支`
				);
				assert.equal(marked.length, 1, `${tag}：应恰好标记 1 个 isCurrentDecadal`);
				assert.equal(
					marked[0].branch,
					dx.palaceBranch,
					`${tag}：isCurrentDecadal 标在了别的宫`
				);
				return "decadal";
			};

			// 基准样本：出生年 1950–2026（范围自 fixtures manifest 自报）。horoscope() 较重，
			// 故每 5 条抽 1（每年恰好 1 条，共 77 条）以控制日常回归耗时。
			// 这 77 张盘 `charts` 已排好，直接复用，见上方 `check` 的 `ready` 参数。
			const sampled = charts.filter((_, i) => i % 5 === 0);
			let baseDecadal = 0;
			for (const { birth, chart } of sampled) {
				if (check(birth, chart) === "childhood") {
					childhood++;
				} else {
					baseDecadal++;
				}
			}
			decadal += baseDecadal;
			// 分桶对账：每条样本必落两桶之一，且 decadal 桶非空——「计数写反」会让某桶
			// 塌掉而在此暴露。（旧语料 1924–1983 时人人早已起运，此断言钉死「全部 decadal」；
			// 基准范围 1950–2026 化后，最新队列虚岁 1–3 为童限，两桶各有其量——童限分支
			// 由 fixtures 天然覆盖，下方的 recent 构造保留为不依赖数据集范围的稳定童限样本。）
			assert.equal(
				baseDecadal + childhood,
				sampled.length,
				"基准样本应恰好落进已起运/童限两桶之一（计数写反会在此暴露）"
			);
			assert.ok(baseDecadal > 0, "已起运桶不应为空（计数写反会在此暴露）");

			// 童限分支的**稳定样本**：基准范围化后 fixtures 已天然含童限盘（最新队列虚岁 1–3），
			// 但那条覆盖随数据链演化会漂——「今天出生」必然虚岁 1，而五行局起运最早也要 2 岁
			//（水二局），故必定落在童限，无论测试在哪一天跑、数据集范围怎么变都保证被覆盖。
			const today = {
				year: now.getFullYear(),
				month: now.getMonth() + 1,
				day: now.getDate(),
			};
			const recent = [
				today,
				{ year: now.getFullYear() - 1, month: 1, day: 1 },
				{ year: now.getFullYear() - 1, month: 6, day: 15 },
				{ year: now.getFullYear() - 3, month: 3, day: 15 },
			];
			for (const base of recent) {
				for (const timeIndex of [0, 6, 9]) {
					if (check({ ...base, timeIndex, gender: "male" }) === "childhood") {
						childhood++;
					} else {
						decadal++;
					}
				}
			}

			assert.ok(decadal > 0, "应覆盖到已起运的盘（否则大限断言从未生效）");
			assert.ok(childhood > 0, "应覆盖到未起运的童限盘（否则童限分支从未生效）");
		});
	});

	// ── 本项目**独有**于上游样本的结构字段（样本无这些字段，故无基准可比）──
	// 只能做自洽断言：它们必须与已有的宫位信息互相印证。
	describe("借宫结构字段（本项目独有）", () => {
		it("oppositeBranch 恒为对宫地支", () => {
			for (const { birth, chart } of charts) {
				for (const p of chart.palaces) {
					assert.equal(
						p.oppositeBranch,
						(p.branch + 6) % 12,
						`${label(birth)}：${p.name}`
					);
				}
			}
		});

		it("isEmpty 当且仅当该宫无主星", () => {
			for (const { birth, chart } of charts) {
				for (const p of chart.palaces) {
					const hasMajor = p.stars.some(s => s.type === "major");
					assert.equal(!!p.isEmpty, !hasMajor, `${label(birth)}：${p.name}`);
				}
			}
		});

		it("空宫必然借对宫主星（borrowedStars 非空且来源为对宫）", () => {
			let emptyCount = 0;
			for (const { birth, chart } of charts) {
				for (const p of chart.palaces) {
					if (!p.isEmpty) {
						continue;
					}
					emptyCount++;
					assert.ok(
						Array.isArray(p.borrowedStars),
						`${label(birth)}：${p.name} 缺 borrowedStars`
					);
					assert.ok(
						p.borrowedStars!.length > 0,
						`${label(birth)}：${p.name} 的 borrowedStars 为空`
					);
					assert.equal(
						p.borrowedFromBranch,
						(p.branch + 6) % 12,
						`${label(birth)}：${p.name} 的借宫来源应为对宫`
					);
				}
			}
			assert.ok(emptyCount > 0, "基准样本中应存在空宫（否则该断言从未真正生效）");
		});
	});

	// ── 合盘的取宫入口 ──
	//
	// cmdsynastry 取夫妻宫 / 福德宫一律经内核 mustPalaceByName，它是按**项目口径宫名**
	// 精确查找的，取不到当场抛错 —— 与项目「宁可启动失败，也不静默产出错盘」的立场一致。
	// 上面「十二宫」块的偏移恒等式保证了 `chart.palaces` 的宫名与位置自洽；
	// 这里守的是**入口本身**的契约：只认全名，认不出就抛，不返回 undefined、也不退化匹配。
	describe("合盘取宫入口（mustPalaceByName）", () => {
		it("12 个项目口径宫名都能取到，且落在偏移恒等式要求的位置", () => {
			for (const { birth, chart } of charts) {
				for (let k = 0; k < 12; k++) {
					const p = mustPalaceByName(chart, PALACE_NAMES_ORDER[k]);
					assert.equal(
						p.branch,
						(chart.soulBranch - k + 12) % 12,
						`${label(birth)}：「${PALACE_NAMES_ORDER[k]}」应落在命宫地支 −${k}`
					);
				}
			}
		});

		it("iztro 旧口径与去宫字简写一律抛错（不静默退化）", () => {
			// `--focus` 确实接受「仆役」「夫妻」这类别名，但那是**参数解析层**的宽容
			// （见 cli/birth/birth-info.ts 的归一化）。宽容若渗进取宫层，写错的名字就不会当场失败，
			// 而是悄悄取到「最像的那个宫」—— 正是本项目反复防的那种静默错盘。
			const chart = charts[0].chart;
			for (const bad of ["仆役", "仆役宫", "夫妻", "福德", "财帛", "兄弟", "命", ""]) {
				assert.throws(
					() => mustPalaceByName(chart, bad),
					/找不到/,
					`「${bad}」不是项目口径全名，应当抛错`
				);
			}
		});
	});

	// ── 生年四化落宫：合盘「四化入夫妻宫」的上游 ──
	//
	// cli/commands/synastry.ts 的 cmdsynastry 按 `x.palace === fuqi.name` 判断四化是否落进夫妻宫，
	// 而 `x` 来自 cli/chart/render.ts 的 locateSihua。这条链路上有两个**静默失效**口：
	//   1. 四化表（内核 data/ 的 SI_HUA_TABLE）里某个星名写错 / 混进杂曜 ——
	//      locateSihua 找不到该星，返回 `palace: null` 而**不抛错**；
	//   2. locateSihua 的落宫口径漂移。
	// 两者都不报错，只是让合盘永远不命中，输出照旧是一句「双方夫妻宫均无生年四化落入」，
	// 读起来完全像正常结论。下面三条一律**不读 locateSihua 的实现**：期望值只来自
	// 「四化表给出的星名」与「那颗星在这张盘上的哪个宫」。
	describe("生年四化落宫（独立预言机）", () => {
		const HUA = ["禄", "权", "科", "忌"] as const;

		it("四化表涉及的星名都能在真实盘上找到", () => {
			// 一张盘即可：十四主星与六吉各恰好出现一次，是上面「星曜」块已断言的不变量。
			const onChart = new Set(charts[0].chart.palaces.flatMap(p => p.stars.map(s => s.name)));
			const missing = new Set<string>();
			for (const arr of Object.values(SI_HUA_TABLE)) {
				for (const star of arr) {
					if (!onChart.has(star)) {
						missing.add(star);
					}
				}
			}
			assert.deepEqual(
				[...missing],
				[],
				`四化表里这些星名在盘上找不到：${[...missing].join("、")}`
			);
		});

		it("四化只落在主星与文昌文曲左辅右弼上", () => {
			// 紫微斗数的知识约束：生年四化不化杂曜。表里混进杂曜（如「红鸾」）同样造成静默
			// 不命中，且比错字更难看出来 —— 它是个真实存在的星名，只是不参与四化。
			const allowed = new Set([...MAJOR_STARS, "文昌", "文曲", "左辅", "右弼"]);
			const bad = new Set<string>();
			for (const arr of Object.values(SI_HUA_TABLE)) {
				for (const star of arr) {
					if (!allowed.has(star)) {
						bad.add(star);
					}
				}
			}
			assert.deepEqual([...bad], [], `四化表里出现了不该化的星：${[...bad].join("、")}`);
		});

		it("locateSihua 的落宫 = 按四化星名直接定位（逐盘）", () => {
			// 独立定位：拿星名到十二宫里逐个找。实现里另有一条「优先匹配主星席位」的
			// 分支（isMajor），也一并核对 —— 它决定了化曜是否被算作该宫的主星四化。
			for (const { birth, chart } of charts) {
				const transforms = getMutagenByStem(getYearStemIndex(chart.birthInfo.year));
				const got = locateSihua(chart, transforms);
				assert.equal(got.length, HUA.length, `${label(birth)}：应返回四条四化`);
				for (const [i, hua] of HUA.entries()) {
					const x = got[i];
					assert.equal(x.hua, hua, `${label(birth)}：第 ${i} 条应是化${hua}`);
					assert.equal(
						x.star,
						transforms[hua],
						`${label(birth)}：化${hua}的星名与四化表不符`
					);
					const p = chart.palaces.find(pp => pp.stars.some(s => s.name === x.star));
					assert.equal(
						x.palace,
						p ? p.name : null,
						`${label(birth)}：${x.star} 的落宫不对`
					);
					assert.equal(
						x.branch,
						p ? BRANCHES[p.branch] : null,
						`${label(birth)}：${x.star} 的落宫地支不对`
					);
					assert.equal(
						x.isMajor,
						!!(p && p.stars.some(s => s.name === x.star && s.type === "major")),
						`${label(birth)}：${x.star} 的 isMajor 与星席位不符`
					);
				}
			}
		});
	});

	// ── 格局识别：两个「静默失效」点 ──
	//
	// 格局层的 detectHuaLuRuCai / detectHuaQuanRuGuan（`patterns/basic.ts`）按**宫名**查找
	// （原先写 `p.name === "财帛"`）。宫名口径改为项目本位后，若不跟着改，这类失效
	// **不报错** —— 两个函数都带 `if (!cai) return` 守卫，格局只是从此永不触发，
	// 输出里静悄悄地少两条判词。
	//
	// 期望值刻意**不走宫名**，改走安星法给出的偏移算术：财帛宫 = 命宫偏移 4，
	// 官禄宫 = 偏移 8（十二宫由命宫逆行排布，见上面的偏移恒等式）。
	// 实现按宫名找、断言按偏移算 —— 两条路径不同，才不是复读机。
	describe("流年/流月四化（独立预言机）", () => {
		// 生年四化（上一组）之外，三合派三层四化还有「流年 / 流月」两动态层：
		// `getYearlyMutagen`（公历年 → 年干，刻意**不**切农历年界）与
		// `getMonthlyMutagen`（五虎遁：流年干 + 农历月序 → 月干）。
		// 此前测试只有「--liunian 非数字报错」一条边角断言，两函数的**算术**零覆盖。
		// 期望值若照抄实现公式就只是复读机，这里全部换第三条路径：
		//   · 五虎遁 ← 口诀独立表（120 格逐格写死，与实现的 startStemOfYin 零共享）
		//   · 流年年干 ← lunar-typescript 年柱 + 万年历固定向量（两条互不相干的路径）

		it("五虎遁月干：全 120 格（10 年干 × 12 农历月）与口诀独立表一致", () => {
			// 口诀：甲己之年丙作首，乙庚之岁戊为头，丙辛必定寻庚起，
			//       丁壬壬位顺行流，戊癸何方发，甲寅之上好追求。
			// 正月（寅月）天干由此起，逐月顺推一位。
			const firstStemOfYinByChant: Record<number, number> = {
				0: 2,
				5: 2, // 甲己 → 丙
				1: 4,
				6: 4, // 乙庚 → 戊
				2: 6,
				7: 6, // 丙辛 → 庚
				3: 8,
				8: 8, // 丁壬 → 壬
				4: 0,
				9: 0, // 戊癸 → 甲
			};
			for (let s = 0; s < 10; s++) {
				for (let m = 1; m <= 12; m++) {
					const expected = (firstStemOfYinByChant[s]! + m - 1) % 10;
					assert.equal(
						getMonthlyStemIndex(s, m),
						expected,
						`${STEMS[s]}年农历${m}月的月干应为${STEMS[expected]}，口诀表与实现分叉`
					);
				}
			}
		});

		it("流年年干与 lunar-typescript 年柱逐年一致（1924–2100）", async () => {
			// 取**年中**（公历 6 月 15 日）取年柱：远离立春（约 2 月）与正月初一
			// （1–2 月）两个切年边界，年干无歧义。lunar-typescript 的 getYearInGanZhi()
			// 按正月初一切年（与本项目同口径），getYearInGanZhiByLiChun() 才是立春界 ——
			// 年中日期两种切法结果相同，故此断言对切年口径不敏感。
			const { Solar } = await import("lunar-typescript");
			for (let y = 1924; y <= 2100; y++) {
				const ganZhi = Solar.fromYmd(y, 6, 15).getLunar().getYearInGanZhi();
				const expected = STEMS.indexOf(ganZhi[0]!);
				assert.ok(expected >= 0, `lunar 年柱「${ganZhi}」的天干不在 STEMS 里`);
				assert.equal(
					getYearlyMutagen(y).stemIndex,
					expected,
					`${y} 年流年干应为${ganZhi[0]}，实现与 lunar-typescript 年柱分叉`
				);
			}
		});

		it("流年年干的万年历固定向量（第三条路径，防 lunar 与实现同错）", () => {
			// 纸面常识写死的已知年份（干支纪年与公历的通行对应），不依赖任何库。
			// 上一条验的是「实现与 lunar 一致」，这条验「两者**共同**的答案没一起错」。
			const known: Array<[number, string]> = [
				[1900, "庚"],
				[1984, "甲"],
				[1996, "丙"],
				[2000, "庚"],
				[2024, "甲"],
				[2026, "丙"],
			];
			for (const [y, stem] of known) {
				assert.equal(
					getYearlyMutagen(y).stemName,
					stem,
					`${y} 年流年干的通行口径为${stem}`
				);
			}
		});
	});

	describe("大限宫干/流日/流时四化（文墨排盘口径扩展层，独立预言机）", () => {
		// 混合口径引入的三层：大限（宫干查表）/ 流日（lunar-typescript 日柱现算）/
		// 流时（五鼠遁）。验证思路与上面同款 —— 期望值全部走**与实现零共享**的第三条路径。
		it("五鼠遁时干：全 60 格（10 日干 × 12 时支）与口诀独立表一致", () => {
			// 口诀：甲己还加甲，乙庚丙作初，丙辛从戊起，丁壬庚子居，戊癸何方发，壬子是真途。
			const ziStemByChant: Record<number, number> = {
				0: 0,
				5: 0, // 甲己 → 甲
				1: 2,
				6: 2, // 乙庚 → 丙
				2: 4,
				7: 4, // 丙辛 → 戊
				3: 6,
				8: 6, // 丁壬 → 庚
				4: 8,
				9: 8, // 戊癸 → 壬
			};
			for (let d = 0; d < 10; d++) {
				for (let h = 0; h < 12; h++) {
					const expected = (ziStemByChant[d]! + h) % 10;
					assert.equal(
						getHourlyStemIndex(d, h),
						expected,
						`${STEMS[d]}日${BRANCHES[h]}时的时干应为${STEMS[expected]}，口诀表与实现分叉`
					);
				}
			}
		});

		it("流时 12（晚子时）归一为子时：不换日干，与上游文墨口径一致", () => {
			for (let d = 0; d < 10; d++) {
				assert.equal(
					getHourlyStemIndex(d, 12),
					getHourlyStemIndex(d, 0),
					`${STEMS[d]}日的晚子时应按当日日干起遁（= 子时），实现分叉`
				);
			}
		});

		it("流日干与 lunar-typescript 日柱对拍（1924–2100 逐年抽样）", async () => {
			// 农历年月日从 Solar 反推（与实现同源取数），日干断言走 lunar 的 getDayGan()
			// —— 同一库的两条 API 路径，抓的是 mutagen.ts 包装层的月号/闰月换算错误。
			const { Solar } = await import("lunar-typescript");
			for (let y = 1924; y <= 2100; y += 37) {
				const lunar = Solar.fromYmd(y, 6, 15).getLunar();
				const rawMonth = Number(lunar.getMonth());
				const isLeap = rawMonth < 0;
				const expected = STEMS.indexOf(lunar.getDayGan());
				assert.ok(expected >= 0, `lunar 日柱「${lunar.getDayGan()}」不在 STEMS 里`);
				assert.equal(
					getDailyStemIndex(
						Number(lunar.getYear()),
						Math.abs(rawMonth),
						Number(lunar.getDay()),
						isLeap
					),
					expected,
					`${y}-06-15 的流日干应为${lunar.getDayGan()}，实现与 lunar 日柱分叉`
				);
			}
		});

		it("流日干的万年历固定向量 + 非法农历日返回 null", async () => {
			const { Solar } = await import("lunar-typescript");
			// 2026-10-01 = 农历丙午年八月十一（纸面锚点，独立于 lunar 复算）
			const lunar = Solar.fromYmd(2026, 10, 1).getLunar();
			assert.equal(
				getDailyStemIndex(
					Number(lunar.getYear()),
					Math.abs(Number(lunar.getMonth())),
					Number(lunar.getDay())
				),
				STEMS.indexOf(lunar.getDayGan()),
				"2026-10-01 的流日干与 lunar 日柱分叉"
			);
			// 非法输入：lunar-typescript 对不存在日期抛错，包装层须吞成 null（CLI 层再转中文报错）。
			assert.equal(getDailyStemIndex(2026, 13, 1), null, "农历十三月不存在，应返回 null");
			assert.equal(getDailyStemIndex(2026, 8, 31), null, "农历日 31 越界，应返回 null");
		});

		it("闰月流月 split 口径：前半月本月干、后半月下月干、闰十二月跨年回正月", () => {
			// 纯算术（月序换算），期望值直接纸面写死。
			assert.equal(getEffectiveMonthlyMonth(4), 4, "非闰月原样返回");
			assert.equal(
				getEffectiveMonthlyMonth(4, { isLeapMonth: true, day: 15 }),
				4,
				"闰月前半月（≤15）取本月"
			);
			assert.equal(
				getEffectiveMonthlyMonth(4, { isLeapMonth: true, day: 16 }),
				5,
				"闰月后半月（>15）取下月"
			);
			assert.equal(
				getEffectiveMonthlyMonth(12, { isLeapMonth: true, day: 20 }),
				1,
				"闰十二月后半跨年回正月"
			);
			assert.equal(
				getEffectiveMonthlyMonth(12, { isLeapMonth: true, day: 3 }),
				12,
				"闰十二月前半月仍取十二月"
			);
		});

		it("大限宫干四化：基准盘逐盘独立复算一致（宫干 × 四化表第三路径）", () => {
			// 对 300 基准盘的首个大限：宫干由盘面 Palace.stem 取，四化由 SI_HUA_TABLE
			// 直接查 —— 与 getDaXianMutagen 内部同源但走**独立复算**路径，抓包装层错误。
			for (const { chart } of charts) {
				if (chart.currentDecadalIndex === -1) {
					continue;
				} // 童限无大限宫干
				const dx = chart.decadals[chart.currentDecadalIndex];
				const palace = chart.palaces.find(p => p.branch === dx.palaceBranch);
				assert.ok(palace, `大限宫 ${dx.palaceBranch} 应在盘上`);
				const expected = SI_HUA_TABLE[palace.stem];
				const got = getDaXianMutagen(chart, chart.currentDecadalIndex);
				assert.ok(got, "当前大限的四化不应为 null");
				assert.equal(got.stemIndex, palace.stem, "宫干索引应取自大限宫的 Palace.stem");
				assert.equal(got.transforms.禄, expected[0], "化禄星应与大限宫干查表一致");
				assert.equal(got.transforms.忌, expected[3], "化忌星应与大限宫干查表一致");
			}
		});
	});

	describe("文墨亮度表（XD2 口径的学理锚点）", () => {
		// 2026-10 口径切换后，基准对拍不再比 brightness（见 test/lib/compare.ts 头注），
		// 亮度正确性由本组保障：纸面学理锚点 + 模块内建的维度自检（validateWenmoBrightness
		// 在 wenmo-brightness.ts 加载时即跑，表坏当场炸）。
		// 锚点全部取「不依赖反编译表也能从学理推出」的格子：
		//   · 太阳午庙（日丽中天）/ 子陷（夜生太阳失辉）—— 两派通则；
		//   · 太阴亥庙（月朗天门）/ 卯陷（日月反背）—— 两派通则；
		//   · 紫微@子 = 闲 —— 上游文墨实证锚（XD2 真盘 27/27 的关键格）。
		it("XD2 学理锚点：日午庙/子陷、月亥庙/卯陷、紫微@子闲", () => {
			assert.equal(wenmoStarBrightness("太阳", 6, "XD2"), "庙", "太阳@午 应庙（日丽中天）");
			assert.equal(wenmoStarBrightness("太阳", 0, "XD2"), "陷", "太阳@子 应陷（夜生失辉）");
			assert.equal(wenmoStarBrightness("太阴", 11, "XD2"), "庙", "太阴@亥 应庙（月朗天门）");
			assert.equal(wenmoStarBrightness("太阴", 3, "XD2"), "陷", "太阴@卯 应陷（日月反背）");
			assert.equal(
				wenmoStarBrightness("紫微", 0, "XD2"),
				"闲",
				"紫微@子 应闲（文墨 XD2 实证锚）"
			);
			// 缺省流派 ≡ XD2（内核常量事实；旋钮退役后默认语义经此断言延续，评审 N3）
			assert.equal(
				wenmoStarBrightness("紫微", 0),
				wenmoStarBrightness("紫微", 0, "XD2"),
				"缺省流派应即 XD2"
			);
		});

		it("QS 7 档制锚点：太阳@子=陷（数值 7 方向）、@卯=庙", () => {
			// QS 表太阳@子 = 7 → 「陷」——钉死「数值大 = 暗」的映射方向
			//（上游曾整表读反为 0=陷，2026-06-20 纠正，此锚防回退）。
			assert.equal(wenmoStarBrightness("太阳", 0, "QS"), "陷", "太阳@子（QS）应陷");
			assert.equal(wenmoStarBrightness("太阳", 3, "QS"), "庙", "太阳@卯（QS）应庙");
		});

		it("排盘装配层覆写生效：主星 brightness 与 brightnessRaw 塌缩一致", () => {
			// generateChart 的一盘抽查：凡 brightnessRaw = 庙/旺 → brightness = bright；
			// 陷/不/闲 → dim。塌缩规则（mapBrightness）与数据面的一致性在此钉住。
			const chart = generateChart({ ...samples[0].birthInfo });
			for (const p of chart.palaces) {
				for (const s of p.stars) {
					if (s.brightnessRaw === undefined) {
						continue;
					}
					const collapse =
						s.brightnessRaw === "庙" || s.brightnessRaw === "旺"
							? "bright"
							: s.brightnessRaw === "陷" ||
								  s.brightnessRaw === "不" ||
								  s.brightnessRaw === "闲"
								? "dim"
								: "normal";
					assert.equal(
						s.brightness,
						collapse,
						`${s.name}@${p.name} 的三档应与细档「${s.brightnessRaw}」塌缩一致`
					);
				}
			}
		});
	});

	describe("文墨 2.5.26 变体数据（静态资产，默认档须对齐现行口径）", () => {
		// 变体表从 APK 逆向抄录，与本仓既有口径是两份独立数据；默认档逐格对齐
		// SI_HUA_TABLE / TIANKUI_TABLE，钉住「抄录无误 + 默认档即本行口径」这一事实。
		it("四化六干默认档逐格对齐 SI_HUA_TABLE", () => {
			for (const [k, variants] of Object.entries(SI_HUA_VARIANTS)) {
				const row = SI_HUA_TABLE[Number(k)];
				assert.ok(row, `天干 ${k} 应有本仓四化口径`);
				assert.deepEqual(
					variants[0],
					row,
					`天干 ${STEMS[Number(k)]} 四化默认档应对齐现行口径`
				);
			}
			// 乙丙丁己无变体表（恒走单一口径），变体表只收录有可选档的六干
			assert.equal(Object.keys(SI_HUA_VARIANTS).length, 6);
		});

		it("魁钺第 1 套除辛位外对齐 TIANKUI_TABLE，辛位保留 APK 版本差异", () => {
			const arr1 = KUI_YUE_VARIANTS[0];
			for (let stem = 0; stem < 10; stem++) {
				if (stem === 7) {
					continue;
				}
				assert.deepEqual(arr1[stem], TIANKUI_TABLE[stem], `天干 ${stem} 魁钺第 1 套应对齐`);
			}
			// 辛位：本仓 [午,寅]=[6,2]，APK 第 1 套 [寅,午]=[2,6]，是真版本差异
			assert.deepEqual(arr1[7], [2, 6]);
			assert.equal(KUI_YUE_VARIANTS.length, 4, "魁钺应有 4 套候选表");
		});

		it("长生六组表结构正确（0/1 占位空，2-6 各 12 支，组 5 同组 2）", () => {
			assert.equal(CHANG_SHENG_TABLES.length, 7);
			assert.deepEqual(CHANG_SHENG_TABLES[0], [[], []]);
			assert.deepEqual(CHANG_SHENG_TABLES[1], [[], []]);
			assert.deepEqual(CHANG_SHENG_TABLES[5], CHANG_SHENG_TABLES[2], "组 5 应与组 2 同");
			for (let i = 2; i < 7; i++) {
				const [顺, 逆] = CHANG_SHENG_TABLES[i];
				assert.equal(顺.length, 12, `长生组 ${i} 顺行应 12 支`);
				assert.equal(逆.length, 12, `长生组 ${i} 逆行应 12 支`);
				assert.equal(new Set(顺).size, 12, `长生组 ${i} 顺行应覆盖全部 12 支`);
			}
		});
	});

	describe("格局识别：化禄入财 / 化权入官（按偏移算术核对）", () => {
		const OFFSET_CAI = 4; // 财帛宫
		const OFFSET_GUAN = 8; // 官禄宫
		/** 按相对命宫的偏移取宫；越界返回 undefined。 */
		const palaceAt = (chart: ZiweiChart, offset: number): Palace | undefined =>
			chart.palaces.find(p => p.branch === (chart.soulBranch - offset + 12) % 12);

		for (const { name, offset, mutagen } of [
			{ name: "化禄入财", offset: OFFSET_CAI, mutagen: "禄" },
			{ name: "化权入官", offset: OFFSET_GUAN, mutagen: "权" },
		] as const) {
			it(`${name}：当且仅当偏移 ${offset} 之宫的主星带化${mutagen}`, () => {
				let yes = 0;
				let no = 0;
				for (const { birth, chart } of charts) {
					const p = palaceAt(chart, offset);
					assert.ok(p, `${label(birth)}：偏移 ${offset} 处没有宫位`);
					const should = p!.stars.some(s => s.type === "major" && s.mutagen === mutagen);
					const got = detectPatterns(chart).some(x => x.name === name);
					assert.equal(
						got,
						should,
						`${label(birth)}：${p!.name}（偏移 ${offset}）主星化${mutagen}=${should}，但格局识别=${got}`
					);
					if (should) {
						yes++;
					} else {
						no++;
					}
				}
				// 两侧都要有样本，否则断言可能在「全 false」上空转全绿
				assert.ok(yes > 0, `基准样本里没有一条化${mutagen}入该宫，正例侧未生效`);
				assert.ok(no > 0, `基准样本里全部化${mutagen}入该宫，反例侧未生效`);
			});
		}

		// ── 格局识别：82 个格局名的独立预言机 ──
		//
		// 格局层（`patterns/`，51 个 detect 函数）产出 **82 个**格局名
		// （「文昌守命 / 文曲守命」由同一个识别器产出）。
		//
		// 【独立性从哪来】
		// 实现定位三方四正 / 夹宫走的是**地支算术**（getSurroundPalaces 的 `[m,(m+4),(m+8),(m+6)]`、
		// getJiaPalaces 的 `(b±1)`）；下面一律走**宫名**（"财帛宫"、"兄弟宫"…），同宫类则走
		// 「找共同容器」而实现是「分别定位再比地支」。两条路径在「怎么从 chart 找到那几个宫」
		// 这一步分岔，任一侧写错都会对不上。宫名本身的正确性由上面「十二宫」块的两条偏移恒等式
		// 独立保证 —— 分层验证，不是同源复读。
		//
		// 【效力边界 · 别高估】
		// · 只核对「格局**是否触发**」。level（90/75/…）不覆盖 —— 它由 bonus/breaking
		//   决定，属判词分级；description / conditions 的文案同理不覆盖
		// · 「昌曲夹命」在基准里触发 **0** 次，其断言是**空转**的，已显式登记
		//   （「火铃夹命」在基准范围 1950–2026 化后实际触发，已移出登记回归真断言）
		// · 预言机复刻的是**实现当前的口径**，不是照命理理想口径重写。两处口径曾与实现分歧
		//   （火贪/铃贪的会照范围、紫府同宫是否限命/迁），已按「与 topic 侧统一」定案，
		//   见 tanWithSha 与紫府同宫两处的说明 —— 现在是**照定案口径**复刻
		// · 「羊陀夹命」与「禄存守命」在 300 条基准上**判定完全相同**（安星法使然，实测 0/300
		//   差异）。两条预言机都在，但它们是同一条命理事实的两面，不是两条独立证据
		describe("格局识别", () => {
			// ══ 定位基础设施：一律走宫名 ══
			const SANFANG_NAMES = ["命宫", "财帛宫", "官禄宫", "迁移宫"];
			const JIA_NAMES = ["兄弟宫", "父母宫"];

			// 参数 n 放宽为 string | undefined：身宫按地支定位时可能取不到宫名（palaceNameOfBranch），
			// 此时 find 不命中、?. 兜底空集，与运行时行为一致。
			/** 按宫名取宫（独立于实现的查找路径）。 */
			const palaceNamed = (chart: ZiweiChart, n: string | undefined): Palace | undefined =>
				chart.palaces.find(p => p.name === n);
			/** 按星名取该星所在的宫。 */
			const starsNamed = (chart: ZiweiChart, n: string | undefined) =>
				palaceNamed(chart, n)?.stars ?? [];
			/** 按星名取盘中所有同名星的宫名列表。 */
			const namesNamed = (chart: ZiweiChart, n: string | undefined): string[] =>
				starsNamed(chart, n).map(s => s.name);
			/** 取某宫的主星名列表。 */
			const majorOf = (chart: ZiweiChart, n: string | undefined) =>
				starsNamed(chart, n).filter(s => s.type === "major");
			/** 取某星带指定四化时所在宫名。 */
			const mutagenStarsIn = (chart: ZiweiChart, n: string | undefined, hua: string) =>
				starsNamed(chart, n).filter(s => s.mutagen === hua);
			const mutagenMajorNames = (
				chart: ZiweiChart,
				n: string | undefined,
				hua: string
			): string[] =>
				majorOf(chart, n)
					.filter(s => s.mutagen === hua)
					.map(s => s.name);
			/** 取三方四正范围内出现的星名。 */
			const sanFangNames = (chart: ZiweiChart): string[] =>
				SANFANG_NAMES.flatMap(n => namesNamed(chart, n));
			/** 按星名定位其所在宫。 */
			const palaceOfStar = (chart: ZiweiChart, s: string): Palace | undefined =>
				chart.palaces.find(p => p.stars.some(x => x.name === s));
			/** 判断数组是否包含全部给定元素。 */
			const hasAll = (arr: string[], ...xs: string[]): boolean =>
				xs.every(x => arr.includes(x));
			/** 两个地支之间的顺行偏移（0–11）。 */
			const offsetBetween = (from: number, to: number): number => (to - from + 12) % 12;

			/** 三方四正里是否有星带某四化（不限 major）—— 三奇加会 / 双禄朝垣用。 */
			function hasMutagenInSanFang(chart: ZiweiChart, hua: string): boolean {
				return SANFANG_NAMES.some(n => mutagenStarsIn(chart, n, hua).length > 0);
			}
			/** 三方四正里是否有**主星**带某四化 —— 科权双会用（实现限定 type === "major"）。 */
			function hasMajorMutagenInSanFang(chart: ZiweiChart, hua: string): boolean {
				return SANFANG_NAMES.some(n => majorOf(chart, n).some(s => s.mutagen === hua));
			}
			/** 地支 → 该支上的宫名（身宫按地支定位，宫名表里没有「身宫」这一宫）。 */
			function palaceNameOfBranch(chart: ZiweiChart, branch: number): string | undefined {
				return chart.palaces.find(p => p.branch === branch)?.name;
			}

			/** 夹命：一颗星在兄弟宫、另一颗在父母宫（两宫＝命宫地支 −1 / +1）。 */
			const jiaPair = (chart: ZiweiChart, a: string, b: string): boolean =>
				(namesNamed(chart, "兄弟宫").includes(a) &&
					namesNamed(chart, "父母宫").includes(b)) ||
				(namesNamed(chart, "兄弟宫").includes(b) &&
					namesNamed(chart, "父母宫").includes(a));

			/** 同宫：两星落在同一个宫（实现是「分别定位再比坐标」，这里是「找共同容器」）。 */
			const sharePalace = (chart: ZiweiChart, a: string, b: string): boolean => {
				const x = palaceOfStar(chart, a);
				const y = palaceOfStar(chart, b);
				return !!x && !!y && x.name === y.name;
			};

			/** 紫微落在命宫或迁移宫（紫府同宫的附加域限制，实现走地支 `(命宫+6)%12`，这里走宫名）。 */
			const ziFuInMingOrQianYi = (chart: ZiweiChart): boolean => {
				const p = palaceOfStar(chart, "紫微");
				return !!p && (p.name === "命宫" || p.name === "迁移宫");
			};

			/** 某星是否入庙（bright）。亮度是排盘产出的事实，两侧无第二条独立路径可走。 */
			const brightStar = (chart: ZiweiChart, s: string): boolean => {
				const p = palaceOfStar(chart, s);
				return p?.stars.find(x => x.name === s)?.brightness === "bright";
			};

			/** 某星是否带指定四化（不限宫、不限主星）。 */
			const starHasHua = (chart: ZiweiChart, s: string, hua: string): boolean => {
				const p = palaceOfStar(chart, s);
				return !!p && p.stars.some(x => x.name === s && x.mutagen === hua);
			};

			/** 火贪 / 铃贪：煞星与贪狼**同宫**（不含会照，也不引用命宫）。
			 *
			 *  **本口径由「两套引擎对齐」定案，取 topic 侧（`analysis.ts` 的
			 *  `detectGeJu`）为准**，不是照命理理想口径重写。曾两侧各有一套：
			 *  analyze 侧要求「贪狼在命宫三方四正 + 煞星与贪狼互为三方四正」（且因三方四正不可传递，
			 *  实测 32 次命中里有 12 次的煞星其实照不到命宫）；topic 侧只要求同宫。
			 *  合并后 analyze 侧改为同宫，**代价是格局不再锚定命宫** —— 贪狼在田宅宫逢火铃也会计入。
			 *
			 *  同宫时火铃并存只出「火贪格」（沿用 topic 的 `else if`），故铃贪的预言机要排除火贪。 */
			/** 判断贪狼是否与指定煞星同宫。 */
			const tanWithSha = (chart: ZiweiChart, shaName: string): boolean => {
				const tan = palaceOfStar(chart, "贪狼");
				const sha = palaceOfStar(chart, shaName);
				return !!tan && !!sha && tan.name === sha.name;
			};

			// ══ 预言机表：格局名 → 「是否应当触发」 ══
			// 非空断言（palaceNamed(c, "命宫")! 等）：十二宫名两两不同且必齐是上面已断言的
			// 不变量，取「命宫」必然命中；实现原样依赖这一点（any 时代取不到即 TypeError），
			// 迁移时用 ! 保持同一失败形态，不悄悄改成静默兜底。
			const ORACLE: Record<string, (c: ZiweiChart) => boolean> = {
				// ── 三方四正包含类 ──
				杀破狼: c => hasAll(sanFangNames(c), "七杀", "破军", "贪狼"),
				// 机月同梁：命宫**三方四正**会齐四星中任意 ≥3 颗。四星齐 level 90，只齐三星 level 60
				// 并在 conditions.breaking 记「不全格」—— 但**触发与否只看 ≥3**，分级不进预言机。
				//
				// 早期口径是「四星齐才触发」，恰好三星的盘另有一个独立格局名
				// 「机月同梁三星会」（level 60）；现已合并为单一「机月同梁」，故本行阈值从 `=== 4`
				// 放宽到 `>= 3`（口径即「两个旧格局的并集」，26 + 55 = 81 盘）。
				//
				// 别再把它收窄成「命宫**三方**（不含迁移宫）」—— 实测那样只剩 26 盘、
				// 55 盘的三星盘一盘不中（四星在命宫三方的个数恒为 0/1/2/4，**永不为 3**），
				// 等于把 analyze 独有的降级覆盖整段删掉，而 topic 侧本来就不报这 55 盘（无矛盾可消）。
				机月同梁: c =>
					["天机", "太阴", "天同", "天梁"].filter(s => sanFangNames(c).includes(s))
						.length >= 3,
				三奇加会: c => ["禄", "权", "科"].every(h => hasMutagenInSanFang(c, h)),
				双禄朝垣: c => hasMutagenInSanFang(c, "禄") && sanFangNames(c).includes("禄存"),
				廉杀羊: c => hasAll(sanFangNames(c), "廉贞", "七杀", "擎羊"),
				巨火羊: c => hasAll(sanFangNames(c), "巨门", "火星", "擎羊"),
				铃昌陀武: c => hasAll(sanFangNames(c), "铃星", "文昌", "陀罗", "武曲"),
				昌曲同会: c =>
					hasAll(sanFangNames(c), "文昌", "文曲") &&
					!(
						namesNamed(c, "命宫").includes("文昌") &&
						namesNamed(c, "命宫").includes("文曲")
					),
				昌曲坐命: c =>
					hasAll(sanFangNames(c), "文昌", "文曲") &&
					namesNamed(c, "命宫").includes("文昌") &&
					namesNamed(c, "命宫").includes("文曲"),
				辅弼同会: c => hasAll(sanFangNames(c), "左辅", "右弼"),
				魁钺同会: c => hasAll(sanFangNames(c), "天魁", "天钺"),
				科权双会: c =>
					hasMajorMutagenInSanFang(c, "科") && hasMajorMutagenInSanFang(c, "权"),
				君臣庆会: c =>
					namesNamed(c, "命宫").includes("紫微") &&
					hasAll(sanFangNames(c), "左辅", "右弼"),
				阳梁昌禄: c => hasAll(sanFangNames(c), "太阳", "天梁", "文昌", "禄存"),

				// ── 同宫 / 对宫类 ──
				// 紫府同宫：紫微天府同宫，且该宫是命宫或迁移宫
				// （口径取 topic 侧 detectGeJu —— 它只认 `hasStar('命宫'|'迁移', ...)`）。
				紫府同宫: c => sharePalace(c, "紫微", "天府") && ziFuInMingOrQianYi(c),

				// 名取古籍简称「廉相格」（全集·卷四「廉贞与天相同宫为『廉相格』」），
				// 见 corpus/data/patterns.ts 的 GEJU_NAME_ALIASES。
				廉相格: c => sharePalace(c, "廉贞", "天相"),
				武曲七杀: c => sharePalace(c, "武曲", "七杀"),
				天同天梁格: c => sharePalace(c, "天同", "天梁"),
				武贪格: c => {
					const w = palaceOfStar(c, "武曲");
					const t = palaceOfStar(c, "贪狼");
					if (!w || !t) {
						return false;
					}
					const d = offsetBetween(w.branch, t.branch);
					if (d !== 0 && d !== 6) {
						return false;
					}
					return SANFANG_NAMES.includes(w.name) || SANFANG_NAMES.includes(t.name);
				},
				日月同宫: c => {
					const s = palaceOfStar(c, "太阳");
					const m = palaceOfStar(c, "太阴");
					return !!s && !!m && s.name === m.name && (s.branch === 1 || s.branch === 7);
				},
				巨日同宫: c => {
					const j = palaceOfStar(c, "巨门");
					const s = palaceOfStar(c, "太阳");
					return !!j && !!s && j.name === s.name && (j.branch === 2 || j.branch === 8);
				},
				府相朝垣: c => {
					const f = palaceOfStar(c, "天府");
					const x = palaceOfStar(c, "天相");
					if (!f || !x || f.name === x.name) {
						return false;
					}
					return SANFANG_NAMES.includes(f.name) && SANFANG_NAMES.includes(x.name);
				},
				火贪格: c => tanWithSha(c, "火星"),
				铃贪格: c => !tanWithSha(c, "火星") && tanWithSha(c, "铃星"),

				// ── 夹宫类 ──
				日月夹命: c => jiaPair(c, "太阳", "太阴"),
				辅弼夹命: c => jiaPair(c, "左辅", "右弼"),
				昌曲夹命: c => jiaPair(c, "文昌", "文曲"),
				魁钺夹命: c => jiaPair(c, "天魁", "天钺"),
				火铃夹命: c => jiaPair(c, "火星", "铃星"),
				空劫夹命: c => jiaPair(c, "地空", "地劫"),
				羊陀夹忌: c =>
					mutagenStarsIn(c, "命宫", "忌").length > 0 && jiaPair(c, "擎羊", "陀罗"),

				// ── 单星坐宫类 ──
				石中隐玉: c => {
					const m = palaceNamed(c, "命宫")!;
					return (
						namesNamed(c, "命宫").includes("巨门") && (m.branch === 0 || m.branch === 6)
					);
				},
				马头带箭: c =>
					palaceNamed(c, "命宫")!.branch === 6 && namesNamed(c, "命宫").includes("擎羊"),
				明珠出海: c =>
					palaceNamed(c, "命宫")!.branch === 7 &&
					majorOf(c, "命宫").length === 0 &&
					hasAll(namesNamed(c, "迁移宫"), "太阳", "太阴"),
				紫微入命: c =>
					namesNamed(c, "命宫").includes("紫微") &&
					!namesNamed(c, "命宫").includes("天府"),
				禄存守命: c => namesNamed(c, "命宫").includes("禄存"),
				禄存守身: c => {
					const p = palaceOfStar(c, "禄存");
					return !!p && p.branch === c.bodyBranch && p.branch !== c.soulBranch;
				},
				天马入命: c => namesNamed(c, "命宫").includes("天马"),
				天马在迁: c => palaceOfStar(c, "天马")?.name === "迁移宫",

				// ── 四化入宫类（固定名） ──
				化禄入财: c => mutagenMajorNames(c, "财帛宫", "禄").length > 0,
				化权入官: c => mutagenMajorNames(c, "官禄宫", "权").length > 0,
				化科入命: c => mutagenMajorNames(c, "命宫", "科").length > 0,
				化科入身: c =>
					mutagenMajorNames(c, "命宫", "科").length === 0 &&
					palaceNamed(c, "命宫")!.branch !== c.bodyBranch &&
					mutagenMajorNames(c, palaceNameOfBranch(c, c.bodyBranch), "科").length > 0,

				// ── 由 db-analysis 收敛进来的 12 个格局名 ──
				// 这些名字此前只在 `detectGeJu` 里手写判定（topic 命令的展示判词）。
				// 现在判定搬进 patterns.ts，本组预言机按**同样口径**复刻 —— 复刻的是迁过来的口径本身，
				// 不是照命理理想口径重写；有分歧要改的是实现与预言机两边，不是只改一边。
				七杀朝斗格: c => {
					const p = palaceOfStar(c, "七杀");
					if (!p) {
						return false;
					}
					// 寅=2 / 申=8：这里走地支**名**，实现走地支**索引**，两条路径在「寅申是哪两支」上分岔
					if (BRANCHES[p.branch] !== "寅" && BRANCHES[p.branch] !== "申") {
						return false;
					}
					return p.name === "命宫" || p.name === "迁移宫";
				},
				// 日月并明：太阳、太阴**同时**入庙（不限宫位，也不要求同宫 —— 后者是「日月同宫」）
				日月并明格: c => brightStar(c, "太阳") && brightStar(c, "太阴"),
				英星入庙格: c => {
					const m = palaceNamed(c, "命宫")!;
					return (
						namesNamed(c, "命宫").includes("破军") &&
						(BRANCHES[m.branch] === "子" || BRANCHES[m.branch] === "午")
					);
				},
				日丽中天格: c =>
					BRANCHES[palaceNamed(c, "命宫")!.branch] === "午" &&
					namesNamed(c, "命宫").includes("太阳"),

				// 昌曲守命：两者同在命宫时只出「文昌守命」（实现取了文昌优先，故文曲那行要排除文昌）
				文昌守命: c => namesNamed(c, "命宫").includes("文昌"),
				文曲守命: c =>
					!namesNamed(c, "命宫").includes("文昌") &&
					namesNamed(c, "命宫").includes("文曲"),
				擎羊入命: c => namesNamed(c, "命宫").includes("擎羊"),

				禄马交驰格: c => {
					const lu = palaceOfStar(c, "禄存");
					const ma = palaceOfStar(c, "天马");
					if (!lu || !ma) {
						return false;
					}
					return (
						lu.name === ma.name ||
						(SANFANG_NAMES.includes(lu.name) && SANFANG_NAMES.includes(ma.name))
					);
				},
				// 羊陀夹命：擎羊陀罗分居命宫两侧。
				// 实测它与「禄存守命」在 300 条基准上**判定完全相同（0/300 差异）**——
				// 这是安星法的必然：擎羊恒在禄存前一位、陀罗恒在后一位，故羊陀夹的永远是禄存所在宫。
				// 保留为两个名字是照 topic 侧的展示口径（那边两个都报），不是判定分歧。
				羊陀夹命: c => jiaPair(c, "擎羊", "陀罗"),
				紫府朝垣格: c =>
					hasAll(sanFangNames(c), "紫微", "天府") &&
					!namesNamed(c, "命宫").includes("紫微") &&
					!namesNamed(c, "命宫").includes("天府"),
				天马落空: c => {
					const p = palaceOfStar(c, "天马");
					return (
						!!p && p.stars.some(s => ["地空", "地劫", "旬空", "截路"].includes(s.name))
					);
				},
				文昌化忌: c => starHasHua(c, "文昌", "忌"),
				文曲化忌: c => starHasHua(c, "文曲", "忌"),
			};

			// 名字由星名派生的格局：逐个穷举不现实，改断「后缀匹配到的名字集合」
			const DERIVED = [
				{ suffix: "化禄入命", palace: "命宫", hua: "禄" },
				{ suffix: "化忌入命", palace: "命宫", hua: "忌" },
				{ suffix: "化忌冲命", palace: "迁移宫", hua: "忌" },
			] as const;
			const DERIVED_SUFFIXES = DERIVED.map(d => d.suffix);

			// 一次算完供下列各 it 复用（否则 70 × 300 次 detectPatterns 太浪费）
			const detected = charts.map(
				({ chart }) => new Set(detectPatterns(chart).map(p => p.name))
			);

			// 基准里触发 **0** 次的格局：断言会退化成空转，显式登记而非静默通过。
			// 将来样本能触发它们时下面会失败，提醒把名字从这里删掉、让它回归真断言。
			const NO_HIT_IN_FIXTURES = new Set(["昌曲夹命"]);

			for (const [name, shouldFire] of Object.entries(ORACLE)) {
				it(`${name}：逐盘与独立预言机一致`, () => {
					let yes = 0;
					let no = 0;
					for (const [i, { birth, chart }] of charts.entries()) {
						const should = shouldFire(chart);
						const got = detected[i].has(name);
						assert.equal(
							got,
							should,
							`${label(birth)}：预言机=${should}，实现=${got}（命宫在${BRANCHES[chart.soulBranch]}）`
						);
						if (should) {
							yes++;
						} else {
							no++;
						}
					}
					// 两侧都要有样本，否则断言可能在「全 false / 全 true」上空转全绿
					if (NO_HIT_IN_FIXTURES.has(name)) {
						assert.equal(
							yes,
							0,
							`${name} 已被触发 ${yes} 次，请从 NO_HIT_IN_FIXTURES 移除`
						);
					} else {
						assert.ok(yes > 0, `${name} 在 300 条基准里一次都没触发，正例侧未生效`);
					}
					assert.ok(no > 0, `${name} 在 300 条基准里全部触发，反例侧未生效`);
				});
			}

			describe("派生名格局（按星名展开）", () => {
				for (const { suffix, palace, hua } of DERIVED) {
					it(`*${suffix}：与「${palace}主星带化${hua}」一一对应`, () => {
						let hits = 0;
						for (const [i, { birth, chart }] of charts.entries()) {
							const want = mutagenMajorNames(chart, palace, hua)
								.map(s => `${s}${suffix}`)
								.sort();
							const got = [...detected[i]].filter(n => n.endsWith(suffix)).sort();
							assert.deepEqual(
								got,
								want,
								`${label(birth)}：*${suffix} 的名字集合不符`
							);
							hits += want.length;
						}
						assert.ok(hits > 0, `300 条基准里没有任何 *${suffix}，断言是空转的`);
					});
				}
			});

			// ── 输出结构不变量：与判定逻辑无关，管的是「产出的东西是不是良构」 ──
			describe("输出结构", () => {
				const LEVELS = new Set([90, 75, 60, 40]);
				const LEGAL_PALACES = new Set([...PALACE_NAMES_ORDER, "身宫"]);

				it("每条 Pattern 的字段完整且取值合法", () => {
					let total = 0;
					for (const { birth, chart } of charts) {
						for (const p of detectPatterns(chart)) {
							total++;
							const at = `${label(birth)} 的「${p.name}」`;
							assert.ok(p.name && typeof p.name === "string", `${at}：name 缺失`);
							assert.ok(LEVELS.has(p.level), `${at}：level 非法（${p.level}）`);
							assert.ok(p.description?.length! > 0, `${at}：description 为空`);
							assert.ok(
								Array.isArray(p.palaces) && p.palaces.length > 0,
								`${at}：palaces 为空`
							);
							for (const pn of p.palaces) {
								assert.ok(
									LEGAL_PALACES.has(pn),
									`${at}：palaces 含非法宫名「${pn}」`
								);
							}
							assert.ok(
								p.conditions?.required?.length! > 0,
								`${at}：conditions.required 为空`
							);
							assert.ok(p.source?.length! > 0, `${at}：source 缺失`);
						}
					}
					assert.ok(total > 1000, `300 条盘只产出 ${total} 条格局，明显偏少`);
				});

				it("同一张盘不返回重名格局", () => {
					for (const { birth, chart } of charts) {
						const names = detectPatterns(chart).map(p => p.name);
						assert.equal(
							new Set(names).size,
							names.length,
							`${label(birth)}：出现重名格局`
						);
					}
				});

				it("没有未被预言机覆盖的格局名（新增格局须同步补预言机）", () => {
					const covered = new Set(Object.keys(ORACLE));
					const uncovered = new Set<string>();
					for (const set of detected) {
						for (const n of set) {
							if (covered.has(n)) {
								continue;
							}
							if (DERIVED_SUFFIXES.some(sfx => n.endsWith(sfx))) {
								continue;
							}
							uncovered.add(n);
						}
					}
					assert.deepEqual(
						[...uncovered].sort(),
						[],
						`以下格局名没有任何预言机覆盖：${[...uncovered].join("、")}`
					);
				});
			});
		});
	});
});

// ── 层 3（续）：格局名的「同现象异名」裁决 ──
//
// 判定早已收敛到一处，但历史上 analyze 与 topic 各叫各的（实测星名集合 0/300
// 不一致，纯命名差异）。显示名已统一，裁决结果记在 corpus/data/patterns.ts 的
// GEJU_NAME_ALIASES。
//
// 裁决依据分两种，**本组按 basis 分别设防**：
// - `corpus`：显示名取**本仓古籍库词频最高者**。期望值来自古籍库**重算**，
//   不是复述常量表——表里的数字是人工实测的，语料一改就作废，变红时该
//   **重新裁决**，不是把表里的数字改大。
// - `convention`：古籍不足以裁决（双零，或两种写法并用且样本仅个位数），
//   改按书写约定统一。这类条目**允许平手甚至落败**，但必须写明理由。
describe("格局名裁决（同现象异名）", () => {
	const paragraphs = ALL_BOOKS.flatMap(b =>
		b.chapters.flatMap(ch => ch.paragraphs.map(p => ({ text: p.text })))
	);
	/** 原文子串计数（与裁决时的口径一致：不区分语境，只比大小） */
	const freq = (name: string): number =>
		paragraphs.reduce((n, p) => n + (p.text.split(name).length - 1), 0);

	it("裁决表结构完整：每条都有异名可对照、有出处、basis 合法、counts 覆盖全部名字", () => {
		assert.ok(GEJU_NAME_ALIASES.length > 0, "裁决表为空");
		for (const a of GEJU_NAME_ALIASES) {
			assert.ok(a.aliases.length > 0, `「${a.canonical}」没有异名，不该进裁决表`);
			assert.ok(a.sources.trim().length > 0, `「${a.canonical}」缺少古籍出处`);
			assert.ok(
				a.basis === "corpus" || a.basis === "convention",
				`「${a.canonical}」的 basis 非法：${String(a.basis)}`
			);
			for (const n of [a.canonical, ...a.aliases]) {
				assert.ok(n in a.counts, `「${a.canonical}」的 counts 缺名字「${n}」`);
			}
		}
	});

	it("basis=convention 的条目必须写明为何不走词频", () => {
		// 「书写统一」与「古籍词频裁决」是两种依据，不能混为一谈。词频裁不了的条目
		// 若连理由都不写，后人只会看到一堆平手的数字，无从判断当初是怎么定的。
		for (const a of GEJU_NAME_ALIASES.filter(x => x.basis === "convention")) {
			assert.ok(
				(a.note ?? "").trim().length > 0,
				`「${a.canonical}」basis=convention 却没写 note —— 必须说明为何古籍不足以裁决`
			);
		}
	});

	it("表里记的词频与古籍库重算结果逐一对得上", () => {
		for (const a of GEJU_NAME_ALIASES) {
			for (const [name, recorded] of Object.entries(a.counts)) {
				assert.equal(
					freq(name),
					recorded,
					`「${name}」表记 ${recorded} 次，古籍库实为 ${freq(name)} 次 —— 语料变了，该重新裁决`
				);
			}
		}
	});

	it("basis=corpus 的条目：现用名词频严格高于它的每一个异名", () => {
		// 只看 corpus —— convention 类本就是「古籍裁不了」才走约定的，允许平手或落败。
		// 这条断言若因语料更新而变红，说明裁决结论该重审。
		for (const a of GEJU_NAME_ALIASES.filter(x => x.basis === "corpus")) {
			for (const alias of a.aliases) {
				assert.ok(
					a.counts[a.canonical] > a.counts[alias],
					`「${a.canonical}」(${a.counts[a.canonical]}) 未高于异名「${alias}」(${a.counts[alias]}) —— 该重新裁决，而不是改数字`
				);
			}
		}
	});

	it("落选的异名不再出现在任何排盘产出里（300 条基准逐盘扫）", () => {
		for (const [i, { birth, chart }] of charts.entries()) {
			const where = `${birth.year}-${birth.month}-${birth.day}`;
			for (const p of detectPatterns(chart)) {
				for (const a of GEJU_NAME_ALIASES) {
					for (const alias of a.aliases) {
						assert.ok(
							!p.name.endsWith(alias),
							`第 ${i} 张盘（${where}）产出旧名「${p.name}」—— 应已统一为「${a.canonical}」`
						);
					}
				}
			}
		}
	});
});

// ── 层 3（续）：topic 侧长判词的守卫 ──
//
// topic 的 `overview` / `personality` 展示 `Pattern.topicDescription`（倪师口吻长判词）。
// 这层长期**零测试覆盖**：判词写错、漏写、或旧的展示标记回流进名字，都不会有断言变红
// —— 这组守卫由此而来。
//
// 口径是**名册双向匹配**：代码里有判词的名字必须都在名册上，名册上的每一条也必须
// 都能在基准里找到对应 —— 「新增格局忘了写判词」与「写了判词没登记」都会红。
describe("topic 长判词（Pattern.topicDescription）", () => {
	/**
	 * 名册：当前**应该**带长判词的格局名。星名派生的用 `*` 通配前缀
	 * （`*化禄入命` 覆盖「太阳化禄入命」「武曲化禄入命」…）。
	 *
	 * 增删判词时同步这张表 —— 它是「哪些格局在 topic 侧展示」的唯一书面记录。
	 */
	const ROSTER = [
		"七杀朝斗格",
		"双禄朝垣",
		"天马落空",
		"廉相格",
		"擎羊入命",
		"文昌化忌",
		"文昌守命",
		"文曲化忌",
		"文曲守命",
		"日丽中天格",
		"日月同宫",
		"日月夹命",
		"日月并明格",
		"机月同梁",
		"杀破狼",
		"武曲七杀",
		"火贪格",
		"禄存守命",
		"禄马交驰格",
		"紫府同宫",
		"紫府朝垣格",
		"羊陀夹命",
		"英星入庙格",
		"火铃夹命",
		"辅弼夹命",
		"铃贪格",
		"魁钺夹命",
		"*化禄入命",
		"*化忌入命",
		"*化忌冲命",
	];
	/** 名册项与格局名的匹配：含 `*` 的按前后缀，否则全等。 */
	const matches = (pat: string, name: string): boolean => {
		const i = pat.indexOf("*");
		return i < 0
			? pat === name
			: name.startsWith(pat.slice(0, i)) && name.endsWith(pat.slice(i + 1));
	};

	const withTopic = new Set<string>();
	const allNames = new Set<string>();
	for (const { chart } of charts) {
		for (const p of detectPatterns(chart)) {
			allNames.add(p.name);
			if (p.topicDescription) {
				withTopic.add(p.name);
			}
		}
	}

	it("判词名册双向匹配：代码里有判词的都在册，在册的都有实现", () => {
		const unlisted = [...withTopic].filter(n => !ROSTER.some(pat => matches(pat, n)));
		assert.deepEqual(
			unlisted,
			[],
			`以下格局有长判词却不在名册里（新增格局请同步 ROSTER）：${unlisted.join("、")}`
		);
		const unimpl = ROSTER.filter(pat => ![...withTopic].some(n => matches(pat, n)));
		assert.deepEqual(
			unimpl,
			[],
			`名册里这些项在 300 条基准上找不到对应判词（判词被删？识别器忘填 topicDescription？）：${unimpl.join("、")}`
		);
	});

	it("每条长判词都成句（长度 > 20）", () => {
		for (const [i, { birth, chart }] of charts.entries()) {
			for (const p of detectPatterns(chart)) {
				if (p.topicDescription !== undefined) {
					assert.ok(
						p.topicDescription.length > 20,
						`第 ${i} 张盘（${birth.year}-${birth.month}-${birth.day}）的「${p.name}」长判词过短（${p.topicDescription.length} 字）：${p.topicDescription}`
					);
				}
			}
		}
	});

	it("格局名不含展示标记（如「（煞格）」）", () => {
		// 警示后缀属于**展示层**，应写进判词而非挂在 name 上 —— name 是查找键，
		// 带上括号标注后，所有按名字比对的地方都会失配。
		for (const name of allNames) {
			assert.ok(
				!name.includes("（") && !name.includes("("),
				`格局名「${name}」带上了展示标记 —— 应剥离并写入判词`
			);
		}
	});
});

// ── analysis 数据键域互证 ──
//
// 宫名键域以 PALACE_NAMES_ORDER（展开形、交友宫口径）为唯一域：analysis 侧按宫名
// 索引的数据表若混入紧凑键（「兄弟」/「仆役」）或半改形态（「交友」），运行时直查会
// 静默 miss、被 ?? "" 与简述兜底吞掉 —— 键域漂移是 typecheck 查不到的缺陷类
// （架构评审 2026-10-24 S1：修复前内容键表 12 键仅 1 命中、主题关键宫大面积 miss）。
// 十四主星名以内核星表为单一真相源，多处键集互证防抄错（三方标签错位事故的同型防线）。
const ANALYSIS_DATA = await load<typeof import("@/analysis/data")>("@/analysis/data");
const { selectGender } = await load<typeof import("@/analysis/lookups")>("@/analysis/lookups");
const KERNEL_STAR_TABLE = await load<typeof import("@/data/stars")>("@/data/stars");
// 键域互证同网（评审 N4 / 第五轮候选 9）：煞星名单（partition 自洽 + 基准盘派生）、
// 命宫摘要两表与合盘两表（主星键集并入 bySrc / 杂曜基准盘派生）。
const { SHA_NAMES, SHA_HARD, SHA_KONG, PATTERN_ASIDES, PATTERN_VERDICTS } =
	await load<typeof import("@/corpus/data/patterns")>("@/corpus/data/patterns");
const { SOUL_KEYWORD_MAP, SOUL_NATURE_MAP } =
	await load<typeof import("@/analysis/soul-summary")>("@/analysis/soul-summary");
const { STAR_IN_FUQI_GU, MARRIAGE_STARS_BRIEF } = await load<
	typeof import("@/synastry/synastry-knowledge")
>("@/synastry/synastry-knowledge");
describe("analysis 数据键域互证", () => {
	const domain = new Set(PALACE_NAMES_ORDER);

	it("宫名键域：分析表宫名键全在 PALACE_NAMES_ORDER 域内（次星宫位 / 内容键映射 / 主题主宫 / 关键宫位 / 魁钺）", () => {
		const bad: string[] = [];
		for (const [star, byPalace] of Object.entries(ANALYSIS_DATA.MINOR_STAR_PALACE_CONTENT)) {
			for (const k of Object.keys(byPalace)) {
				if (!domain.has(k)) {
					bad.push(`MINOR_STAR_PALACE_CONTENT[${star}].${k}`);
				}
			}
		}
		for (const k of Object.keys(ANALYSIS_DATA.PALACE_TO_CONTENT_KEY)) {
			if (!domain.has(k)) {
				bad.push(`PALACE_TO_CONTENT_KEY.${k}`);
			}
		}
		for (const [topic, palace] of Object.entries(ANALYSIS_DATA.TOPIC_PALACE_NAME)) {
			if (!domain.has(palace)) {
				bad.push(`TOPIC_DEFS[${topic}].palace（主宫）`);
			}
		}
		for (const [topic, rules] of Object.entries(ANALYSIS_DATA.TOPIC_KEY_PALACES)) {
			for (const r of rules) {
				if (!domain.has(r.palace)) {
					bad.push(`TOPIC_DEFS[${topic}].keyPalaces.${r.palace}`);
				}
			}
		}
		for (const k of Object.keys(ANALYSIS_DATA.KUI_YUE_GUIREN_MAP)) {
			if (!domain.has(k)) {
				bad.push(`KUI_YUE_GUIREN_MAP.${k}`);
			}
		}
		assert.deepEqual(
			bad,
			[],
			`以下宫名键不在运行时宫名域内（紧凑形/旧口径会静默 miss，应改为 PALACE_NAMES_ORDER 展开形）：\n${bad.join("\n")}`
		);
	});

	it("格局补注键域：PATTERN_ASIDES 外层条目 ⊆ 判词表条目、内层星名 ⊆ 内核主星域", () => {
		// 消费点 patterns/enhancing.ts：fillVerdict 直接索引判词表（无 ?.），补注按星 ?? "" 落空 ——
		// 外层条目改名、内层星名抄错都会静默产出缺补注的判词，与键域漂移同型拦截。
		// 按星稀疏（其余主星无补注）是 corpus/data/patterns.ts jsdoc 的文档化设计，不在此列。
		const verdictKeys = new Set(Object.keys(PATTERN_VERDICTS));
		const majorStars = new Set(Object.keys(KERNEL_STAR_TABLE.STAR_DESCRIPTIONS));
		const bad: string[] = [];
		for (const [entry, byStar] of Object.entries(PATTERN_ASIDES)) {
			if (!verdictKeys.has(entry)) {
				bad.push(`PATTERN_ASIDES[${entry}]（判词表无此条目）`);
			}
			for (const star of Object.keys(byStar)) {
				if (!majorStars.has(star)) {
					bad.push(`PATTERN_ASIDES[${entry}].${star}`);
				}
			}
		}
		assert.deepEqual(
			bad,
			[],
			`格局补注键漂移（外层条目不在判词表 / 内层星名不在内核主星域）：\n${bad.join("\n")}`
		);
	});

	it("宫名键域：内容键表 12 宫齐、每颗次星 12 宫齐（运行时直查全命中的完备性）", () => {
		assert.equal(
			Object.keys(ANALYSIS_DATA.PALACE_TO_CONTENT_KEY).length,
			PALACE_NAMES_ORDER.length,
			"PALACE_TO_CONTENT_KEY 应覆盖全部十二宫"
		);
		assert.equal(
			Object.keys(ANALYSIS_DATA.KUI_YUE_GUIREN_MAP).length,
			PALACE_NAMES_ORDER.length,
			"KUI_YUE_GUIREN_MAP 应覆盖全部十二宫（魁钺落任何宫都有贵人倾向断语）"
		);
		const sparse = Object.entries(ANALYSIS_DATA.MINOR_STAR_PALACE_CONTENT)
			.filter(([, t]) => Object.keys(t).length !== PALACE_NAMES_ORDER.length)
			.map(([s, t]) => `${s}（${Object.keys(t).length} 宫）`);
		assert.deepEqual(sparse, [], `次星宫位表每星应 12 宫齐，缺失的星：${sparse.join("、")}`);
	});

	it("十四主星键集：星曜内容 / 简述 / 命宫摘要两表 / 合盘夫妻宫断语 与内核星表同键集", async () => {
		const truth = [...Object.keys(KERNEL_STAR_TABLE.STAR_DESCRIPTIONS)].sort();
		assert.equal(truth.length, 14, "内核星表应是十四主星");
		const bySrc: Array<[string, string[]]> = [
			["STAR_CONTENT_MAP", Object.keys(ANALYSIS_DATA.STAR_CONTENT_MAP).sort()],
			["STAR_BRIEF", Object.keys(ANALYSIS_DATA.STAR_BRIEF).sort()],
			["soul-summary SOUL_KEYWORD_MAP", Object.keys(SOUL_KEYWORD_MAP).sort()],
			["soul-summary SOUL_NATURE_MAP", Object.keys(SOUL_NATURE_MAP).sort()],
			["synastry STAR_IN_FUQI_GU", Object.keys(STAR_IN_FUQI_GU).sort()],
		];
		const diff = bySrc.filter(([, keys]) => JSON.stringify(keys) !== JSON.stringify(truth));
		assert.deepEqual(
			diff.map(([src]) => src),
			[],
			`以下星名键集与内核星表（单一真相源）不一致：\n${diff.map(([src, keys]) => `${src}: ${keys.join("、")}`).join("\n")}`
		);
	});

	it("煞星名单键域：SHA 三表 partition 自洽 + 六煞在基准盘上以 type=tough 实际出现（评审 N4）", () => {
		// partition 承诺此前只有注释（corpus/data/patterns.ts 头注）——「名单自相矛盾
		// 不可见」的状态在此终结；「名字漂移 → 计煞恒 0 → 破格判定静默失效」同型拦截。
		const union = [...new Set([...SHA_HARD, ...SHA_KONG])].sort();
		assert.deepEqual(union, [...SHA_NAMES].sort(), "SHA_HARD ∪ SHA_KONG 应等于 SHA_NAMES 全集");
		const overlap = SHA_HARD.filter(n => SHA_KONG.includes(n));
		assert.deepEqual(
			overlap,
			[],
			`SHA_HARD 与 SHA_KONG 应互不相交（空劫不在四煞内），重叠：${overlap.join("、")}`
		);
		// 名单键 ⊆ 运行时星名：300 条固定基准夹具（deterministic）上六煞全部以 tough
		// 出现过。刻意不导出内核 TOUGH_STARS 做精确互证 —— 为一个测试扩大冻结契约面
		// 不成比例（评审 N4 拍板走基准盘派生）。
		const toughSeen = new Set<string>();
		for (const { chart } of charts) {
			for (const p of chart.palaces) {
				for (const s of p.stars) {
					if (s.type === "tough") {
						toughSeen.add(s.name);
					}
				}
			}
		}
		const missing = SHA_NAMES.filter(n => !toughSeen.has(n));
		assert.deepEqual(
			missing,
			[],
			`煞星名单有名字在 300 条基准盘上从未以 tough 出现（名字漂移或类型域漂移）：${missing.join("、")}`
		);
	});

	it("合盘杂曜键域：MARRIAGE_STARS_BRIEF 键在基准盘上实际出现（评审候选 9 同网邻位）", () => {
		// 杂曜域没有内核名单真相源（红鸾天喜等不进 TOUGH/SOFT 名单），互证走基准盘派生：
		// 300 条固定夹具上九曜全部实际出现（type=minor）—— 名字抄错在此当场红。
		const seen = new Set<string>();
		for (const { chart } of charts) {
			for (const p of chart.palaces) {
				for (const s of p.stars) {
					seen.add(s.name);
				}
			}
		}
		const missing = Object.keys(MARRIAGE_STARS_BRIEF).filter(n => !seen.has(n));
		assert.deepEqual(
			missing,
			[],
			`合盘杂曜名单有名字在基准盘上从未出现：${missing.join("、")}`
		);
	});
});

// ── 条件分支迁移守卫（structure-content-branches）──
//
// 双向盯：非豁免条目必须已迁移为 BranchedContent（收敛断言），已迁移条目的 common
// 不得残留条件句式（质量断言）。豁免清单（BRANCH_MIGRATION_EXEMPT）显式登记未迁移
// 条目，条目可数 —— 「豁免必须看得见」同一纪律。
describe("条件分支迁移守卫", () => {
	const CONTEXT_KEYS = [
		"mingGong",
		"personality",
		"xiongDi",
		"fuQi",
		"ziNv",
		"caiBo",
		"jiE",
		"qianYi",
		"jiaoYou",
		"guanLu",
		"tianZhai",
		"fuDe",
		"fuMu",
	] as const;
	const COND_ANY = /(若有|若|逢)?化[禄权科忌](则|时|，)|(入庙|庙旺|落陷)(者|时)?则/;
	/** 判别是否为条件分支结构（`common` + 四化/亮度子句）。 */
	const isBranched = (v: unknown): v is BranchedContent =>
		typeof v === "object" && v !== null && ("sihua" in v || "brightness" in v);

	it("迁移收敛：非豁免条目必须已迁移为 BranchedContent，豁免清单条目可数", () => {
		const bad: string[] = [];
		for (const [star, profile] of Object.entries(ANALYSIS_DATA.STAR_CONTENT_MAP)) {
			for (const key of CONTEXT_KEYS) {
				const v = profile[key];
				if (v === undefined || isBranched(v)) {
					continue;
				}
				const text = selectGender(v, "male");
				if (
					COND_ANY.test(text) &&
					!(`${star}/${key}` in ANALYSIS_DATA.BRANCH_MIGRATION_EXEMPT)
				) {
					bad.push(`${star}/${key}`);
				}
			}
		}
		assert.deepEqual(bad, [], `以下条目含条件句但未迁移且未登记豁免：\n${bad.join("\n")}`);
	});

	it("迁移质量：已迁移条目的 common 不得残留段首条件句式", () => {
		const bad: string[] = [];
		for (const [star, profile] of Object.entries(ANALYSIS_DATA.STAR_CONTENT_MAP)) {
			for (const key of CONTEXT_KEYS) {
				const v = profile[key];
				if (!isBranched(v)) {
					continue;
				}
				const text = selectGender(v.common, "male");
				const leaked = text
					.split(/[；。]/)
					.some(seg => /^(若有|若|逢)?化[禄权科忌](则|时|，)/.test(seg.trim()));
				if (leaked) {
					bad.push(`${star}/${key}`);
				}
			}
		}
		assert.deepEqual(
			bad,
			[],
			`以下已迁移条目的 common 残留条件句式（拆分不完整）：\n${bad.join("\n")}`
		);
	});

	it("投影：命中分支逐字出现、未命中分支不出现（太阳·子女 亮度 + 化忌双条件）", async () => {
		const { selectBranches } =
			await load<typeof import("@/analysis/lookups")>("@/analysis/lookups");
		const raw = ANALYSIS_DATA.STAR_CONTENT_MAP["太阳"].ziNv;
		assert.ok(
			typeof raw === "object" && raw !== null && "brightness" in raw,
			"太阳·子女应已迁移"
		);
		const bc = raw as {
			common: unknown;
			sihua?: Record<string, string>;
			brightness?: Record<string, string>;
		};
		const jiText = bc.sihua?.ji ?? "";
		const brightText = bc.brightness?.bright ?? "";
		const dimText = bc.brightness?.dim ?? "";
		const hit = selectBranches(raw as never, { mutagen: "忌", brightness: "dim" }, "male");
		assert.ok(hit.includes(jiText), "命中化忌子句应逐字出现");
		assert.ok(hit.includes(dimText), "命中落陷子句应逐字出现");
		assert.ok(!hit.includes(brightText), "未命中的入庙分支不应出现");
		const miss = selectBranches(raw as never, { mutagen: "", brightness: "bright" }, "male");
		assert.ok(miss.includes(brightText), "命中入庙子句应逐字出现");
		assert.ok(!miss.includes(jiText), "未命中的化忌分支不应出现");
	});
});
