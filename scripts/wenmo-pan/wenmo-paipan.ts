/**
 * @file 文墨天机完整排盘与六层运限入口。
 * @packageDocumentation
 *
 * 公历生辰 → 历法归一化（真太阳时/晚子时/闰月）→ 完整文墨命盘（14 主星 + 14 辅煞 +
 * 全部杂曜 + 四组十二神 + 亮度 + 四化 + 大限/小限）及任意目标时刻的六层运限快照。
 */

import { Solar } from "lunar-typescript";
import {
	z10,
	z12,
	isYangGan,
	wuHuDun,
	resolveConfig,
	calcPalaceStems,
	calcMingGong,
	calcShenGong,
	calcWuXingJu,
	calcZiweiPalace,
	calcMingZhu,
	calcShenZhu,
	calcZiNianDouJun,
	placeMajorStars,
	placeZuoYou,
	placeWenChangWenQu,
	placeTianKuiYue,
	placeLuCunQingTuo,
	placeHuoLing,
	placeDiKongJie,
	placeTianMa,
	placeMinorStars,
	placeChangSheng12,
	placeBoShi12,
	placeSuiQian12,
	placeJiangQian12,
	calcSiHuaForStem,
	buildPalaceLabels,
	calcDaXianList,
	calcTongXianPalace,
	calcXiaoXianPalace,
	buildFortuneLayer,
	makeStarPlacement,
	type BirthInput,
	type CalendarInfo,
	type DaXianItem,
	type FortunePeriodLayer,
	type GanIndex,
	type PalaceInfo,
	type SiHuaKind,
	type StarPlacement,
	type WenmoChart,
	type ZhiIndex,
} from "./wenmo-engine";
import { DI_ZHI, TIAN_GAN, WU_XING_JU, XIAOXIAN_START } from "./wenmo-tables";

/** 公历小时（0..23）→ 地支序（0=子 .. 11=亥）。 */
const HOUR_TO_ZHI: readonly ZhiIndex[] = [
	0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 0,
];

/** 运限查询目标时间（公历）。 */
export interface FortuneTarget {
	/** 目标公历年。 */
	year: number;
	/** 目标公历月 1..12（默认 6）。 */
	month?: number;
	/** 目标公历日 1..31（默认 15）。 */
	day?: number;
	/** 目标公历时 0..23（默认 12）。 */
	hour?: number;
}

/** 任意目标时刻的六层运限完整快照。 */
export interface WenmoFortuneSnapshot {
	/** 目标时刻农历年/月/日/时支与虚岁。 */
	targetLunar: {
		year: number;
		month: number;
		isLeapMonth: boolean;
		day: number;
		hourZhi: ZhiIndex;
		yearGan: GanIndex;
		yearZhi: ZhiIndex;
		monthGan: GanIndex;
		dayGan: GanIndex;
		dayZhi: ZhiIndex;
		hourGan: GanIndex;
		nominalAge: number;
	};
	/** 是否处于童限（虚岁 < 五行局数）。 */
	isTongXian: boolean;
	/** 当前所在大限条目（童限时为 undefined）。 */
	currentDaXian: DaXianItem | undefined;
	/** 大限（或童限）运限层。 */
	daXian: FortunePeriodLayer;
	/** 小限运限层。 */
	xiaoXian: FortunePeriodLayer;
	/** 流年运限层。 */
	liuNian: FortunePeriodLayer;
	/** 流月运限层。 */
	liuYue: FortunePeriodLayer;
	/** 流日运限层。 */
	liuRi: FortunePeriodLayer;
	/** 流时运限层。 */
	liuShi: FortunePeriodLayer;
	/** 流年岁前十二神（按地支 0..11 索引）。 */
	liuNianSuiQian: string[];
	/** 流年将前十二神（按地支 0..11 索引）。 */
	liuNianJiangQian: string[];
	/** 流年博士十二神（按地支 0..11 索引）。 */
	liuNianBoShi: string[];
}

/** 对公历日期时间做分钟偏移（UTC 运算避免宿主时区夏令时干扰）。
 * @param y - 年。
 * @param m - 月 1..12。
 * @param d - 日 1..31。
 * @param h - 时 0..23。
 * @param min - 分 0..59。
 * @param deltaMinutes - 偏移分钟数（可负）。
 * @returns 偏移后的公历年月日时分。
 */
function shiftSolarMinutes(
	y: number,
	m: number,
	d: number,
	h: number,
	min: number,
	deltaMinutes: number
): { year: number; month: number; day: number; hour: number; minute: number } {
	const ms = Date.UTC(y, m - 1, d, h, min, 0) + Math.round(deltaMinutes) * 60_000;
	const dt = new Date(ms);
	return {
		year: dt.getUTCFullYear(),
		month: dt.getUTCMonth() + 1,
		day: dt.getUTCDate(),
		hour: dt.getUTCHours(),
		minute: dt.getUTCMinutes(),
	};
}

/** 从 `lunar-typescript` 干支字符串解析 0-based 天干与地支。
 * @param gz - 二字干支字符串（如 `"庚午"`）。
 * @returns `[gan, zhi]`。
 */
function parseGanZhi(gz: string): [GanIndex, ZhiIndex] {
	const gan = TIAN_GAN.indexOf(gz[0] as (typeof TIAN_GAN)[number]);
	const zhi = DI_ZHI.indexOf(gz[1] as (typeof DI_ZHI)[number]);
	if (gan < 0 || zhi < 0) {
		throw new Error(`无法解析干支: ${gz}`);
	}
	return [gan, zhi];
}

/** 五鼠遁：日干 + 时支 → 时干（0..9）。
 * @param dayGan - 日干序 0..9。
 * @param hourZhi - 时支序 0..11。
 * @returns 时干序 0..9。
 */
function wuShuDun(dayGan: GanIndex, hourZhi: ZhiIndex): GanIndex {
	const ziGan = (dayGan % 5) * 2;
	return z10(ziGan + hourZhi);
}

/** 规范化出生历法信息（真太阳时、晚子时、闰月折算）。
 * @param input - 出生输入。
 * @returns 归一化后的历法信息。
 */
function resolveCalendar(input: BirthInput): CalendarInfo {
	const cfg = resolveConfig(input.config);
	const rawMin = input.minute ?? 0;
	const offsetMin =
		input.useTrueSolar && input.longitude != null ? (input.longitude - 120) * 4 : 0;
	const adj =
		offsetMin !== 0
			? shiftSolarMinutes(input.year, input.month, input.day, input.hour, rawMin, offsetMin)
			: {
					year: input.year,
					month: input.month,
					day: input.day,
					hour: input.hour,
					minute: rawMin,
				};

	const isLateZi = adj.hour === 23;
	const calDate =
		isLateZi && cfg.lateZiMode === "nextDay"
			? shiftSolarMinutes(adj.year, adj.month, adj.day, 0, 0, 24 * 60)
			: adj;

	const solar = Solar.fromYmdHms(
		calDate.year,
		calDate.month,
		calDate.day,
		isLateZi ? 0 : adj.hour,
		adj.minute,
		0
	);
	const lunar = solar.getLunar();
	const signedMonth = lunar.getMonth();
	const isLeapMonth = signedMonth < 0;
	const lunarMonthRaw = Math.abs(signedMonth);
	const lunarDay = lunar.getDay();

	let lunarMonth = lunarMonthRaw;
	if (isLeapMonth) {
		if (cfg.leapMonthMode === "next" || (cfg.leapMonthMode === "mid15" && lunarDay > 15)) {
			lunarMonth = (lunarMonthRaw % 12) + 1;
		}
	}

	const [yearGan, yearZhi] = parseGanZhi(lunar.getYearInGanZhi());
	const hourZhi = HOUR_TO_ZHI[adj.hour];

	return {
		solarYear: adj.year,
		solarMonth: adj.month,
		solarDay: adj.day,
		solarHour: adj.hour,
		solarMinute: adj.minute,
		lunarYear: lunar.getYear(),
		lunarMonthRaw,
		lunarMonth,
		isLeapMonth,
		lunarDay,
		yearGan,
		yearZhi,
		hourZhi,
		isLateZi,
	};
}

/**
 * 完整排盘：公历生辰 → 文墨天机全量命盘。
 * @param input - 出生时间、性别与可选流派配置。
 * @returns 完整 `WenmoChart` 结构。
 */
export function paipan(input: BirthInput): WenmoChart {
	const config = resolveConfig(input.config);
	const calendar = resolveCalendar(input);
	const { yearGan, yearZhi, lunarMonth, lunarDay, hourZhi, lunarYear } = calendar;
	const { gender } = input;
	const school = config.brightnessSchool;

	// 1. 命宫 / 身宫 / 宫干 / 五行局 / 命主 / 身主 / 子年斗君
	const mingGong = calcMingGong(lunarMonth, hourZhi);
	const shenGong = calcShenGong(lunarMonth, hourZhi);
	const palaceStems = calcPalaceStems(yearGan);
	const wuXingJu = calcWuXingJu(yearGan, mingGong);
	const ziweiPalace = calcZiweiPalace(lunarDay, wuXingJu);
	const mingZhu = calcMingZhu(mingGong, yearZhi, config.mingZhuMode);
	const shenZhu = calcShenZhu(yearZhi);
	const ziNianDouJun = calcZiNianDouJun(lunarMonth, hourZhi);

	// 2. 安 14 主星 + 14 辅煞 + 全部杂曜
	const allStars: StarPlacement[] = [];
	const starPalaceById = new Map<number, number>();
	const add = (
		id: number,
		category: "major" | "auxiliary" | "minor",
		palace: number,
		isSecondary = false
	) => {
		const item = makeStarPlacement(id, category, palace, school, isSecondary);
		allStars.push(item);
		if (!isSecondary && !starPalaceById.has(id)) {
			starPalaceById.set(id, palace);
		}
	};

	for (const { id, palace } of placeMajorStars(ziweiPalace)) {
		add(id, "major", palace);
	}

	const { wenChang, wenQu } = placeWenChangWenQu(hourZhi);
	const { zuoFu, youBi } = placeZuoYou(lunarMonth);
	const { kui, yue } = placeTianKuiYue(yearGan, config.kuiYue);
	const { luCun, qingYang, tuoLuo } = placeLuCunQingTuo(yearGan);
	const tianMa = placeTianMa(yearZhi, lunarMonth, config.tianMaMode);
	const { huo, ling } = placeHuoLing(yearZhi, hourZhi);
	const { kong, jie } = placeDiKongJie(hourZhi);

	add(15, "auxiliary", wenChang);
	add(16, "auxiliary", wenQu);
	add(17, "auxiliary", zuoFu);
	add(18, "auxiliary", youBi);
	add(19, "auxiliary", kui);
	add(20, "auxiliary", yue);
	add(21, "auxiliary", luCun);
	add(22, "auxiliary", tianMa);
	add(23, "auxiliary", huo);
	add(24, "auxiliary", ling);
	add(25, "auxiliary", qingYang);
	add(26, "auxiliary", tuoLuo);
	add(27, "auxiliary", kong);
	add(28, "auxiliary", jie);

	const minorEntries = placeMinorStars({
		yearGan,
		yearZhi,
		lunarMonth,
		lunarDay,
		hourZhi,
		gender,
		mingGong,
		shenGong,
		zuoFu,
		youBi,
		wenChang,
		wenQu,
		config,
	});
	for (const entry of minorEntries) {
		add(entry.id, "minor", entry.palace, entry.isSecondary ?? false);
	}

	// 3. 生年四化 + 命宫宫干四化，并回标星曜生年四化
	const siHua = calcSiHuaForStem(yearGan, starPalaceById, config);
	const mingGongSiHua = calcSiHuaForStem(palaceStems[mingGong], starPalaceById, config);
	const natalSiHuaMap = new Map<number, SiHuaKind>([
		[siHua.lu.starId, "lu"],
		[siHua.quan.starId, "quan"],
		[siHua.ke.starId, "ke"],
		[siHua.ji.starId, "ji"],
	]);
	for (const star of allStars) {
		const kind = natalSiHuaMap.get(star.id);
		if (kind) {
			star.natalSiHua = kind;
		}
	}

	// 4. 四组十二神
	const changShengArr = placeChangSheng12(wuXingJu, yearGan, gender, config);
	const boShiArr = placeBoShi12(yearGan, yearGan, gender);
	const suiQianArr = placeSuiQian12(yearZhi);
	const jiangQianArr = placeJiangQian12(yearZhi);

	// 5. 大限 / 小限 / 本命宫名
	const palLabels = buildPalaceLabels(mingGong);
	const daXianList = calcDaXianList({
		mingGong,
		wuXingJu,
		yearGan,
		birthLunarYear: lunarYear,
		gender,
		palaceStems,
	});
	const dxByPalace = new Map<number, DaXianItem>();
	for (const item of daXianList) {
		dxByPalace.set(item.palace, item);
	}

	const xxStart = XIAOXIAN_START[yearZhi];
	const palaces: PalaceInfo[] = [];
	for (let b = 0; b < 12; b++) {
		const dx = dxByPalace.get(b)!;
		const firstAge =
			gender === "male" ? ((b - xxStart + 12) % 12) + 1 : ((xxStart - b + 12) % 12) + 1;
		palaces.push({
			branch: b,
			stem: palaceStems[b],
			label: palLabels[b],
			natalIndex: z12(mingGong - b),
			isShenGong: b === shenGong,
			daXianStart: dx.ageStart,
			daXianEnd: dx.ageEnd,
			xiaoXianAges: [firstAge, firstAge + 12, firstAge + 24, firstAge + 36, firstAge + 48],
			stars: allStars.filter(s => s.palace === b),
			changSheng: changShengArr[b],
			boShi: boShiArr[b],
			suiQian: suiQianArr[b],
			jiangQian: jiangQianArr[b],
		});
	}

	return {
		calendar,
		config,
		gender,
		yearGan,
		yearZhi,
		isYangYear: isYangGan(yearGan),
		mingGong,
		shenGong,
		wuXingJu,
		ziweiPalace,
		mingZhu,
		shenZhu,
		ziNianDouJun,
		palaces,
		allStars,
		siHua,
		mingGongSiHua,
		daXianList,
	};
}

/**
 * 计算任意公历目标时刻的六层运限快照（大限/童限、小限、流年、流月、流日、流时）。
 * @param chart - 本命盘对象。
 * @param target - 目标公历时间。
 * @returns 六层运限快照。
 */
export function paipanFortune(chart: WenmoChart, target: FortuneTarget): WenmoFortuneSnapshot {
	const tMonth = target.month ?? 6;
	const tDay = target.day ?? 15;
	const tHour = target.hour ?? 12;
	const solar = Solar.fromYmdHms(target.year, tMonth, tDay, tHour, 0, 0);
	const lunar = solar.getLunar();

	const lYear = lunar.getYear();
	const signedMonth = lunar.getMonth();
	const isLeapMonth = signedMonth < 0;
	const lMonth = Math.abs(signedMonth);
	const lDay = lunar.getDay();
	const tHourZhi = HOUR_TO_ZHI[tHour];

	const [lnGan, lnZhi] = parseGanZhi(lunar.getYearInGanZhi());
	const [lrGan, lrZhi] = parseGanZhi(lunar.getDayInGanZhi());
	const lyGan = z10(wuHuDun(lnGan) + lMonth - 1);
	const lsGan = wuShuDun(lrGan, tHourZhi);
	const nominalAge = Math.max(1, lYear - chart.calendar.lunarYear + 1);

	const starPalaceById = new Map<number, number>();
	for (const s of chart.allStars) {
		if (!s.isSecondary && !starPalaceById.has(s.id)) {
			starPalaceById.set(s.id, s.palace);
		}
	}
	const birthHourZhi = chart.calendar.hourZhi;
	const cfg = chart.config;

	// 1. 大限 / 童限
	const isTongXian = nominalAge < chart.wuXingJu;
	const currentDaXian = isTongXian
		? undefined
		: (chart.daXianList.find(d => nominalAge >= d.ageStart && nominalAge <= d.ageEnd) ??
			chart.daXianList[chart.daXianList.length - 1]);
	const dxPalace = isTongXian
		? (calcTongXianPalace(chart.mingGong, nominalAge) ?? chart.mingGong)
		: currentDaXian!.palace;
	const dxStem = chart.palaces[dxPalace].stem;
	const daXian = buildFortuneLayer({
		mingGong: dxPalace,
		siHuaStem: dxStem,
		starStem: dxStem,
		branch: dxPalace,
		birthHourZhi,
		starPalaceById,
		config: cfg,
	});

	// 2. 小限（四化用小限宫宫干）
	const xxPalace = calcXiaoXianPalace(chart.yearZhi, chart.gender, nominalAge);
	const xxStem = chart.palaces[xxPalace].stem;
	const xiaoXian = buildFortuneLayer({
		mingGong: xxPalace,
		siHuaStem: xxStem,
		starStem: xxStem,
		branch: xxPalace,
		birthHourZhi,
		starPalaceById,
		config: cfg,
	});

	// 3. 流年（流年命宫 = 流年支；四化按配置取流年干或流年命宫干）
	const lnPalace = lnZhi;
	const lnSiHuaStem = cfg.liuNianSiHua === 2 ? chart.palaces[lnPalace].stem : lnGan;
	const liuNian = buildFortuneLayer({
		mingGong: lnPalace,
		siHuaStem: lnSiHuaStem,
		starStem: lnGan,
		branch: lnZhi,
		birthHourZhi,
		starPalaceById,
		config: cfg,
	});

	// 4. 流月（流年正月宫 = 子年斗君 + 流年支，顺数农历月）
	const lyFirstPalace = z12(chart.ziNianDouJun + lnZhi);
	const lyPalace = z12(lyFirstPalace + lMonth - 1);
	const liuYue = buildFortuneLayer({
		mingGong: lyPalace,
		siHuaStem: lyGan,
		starStem: lyGan,
		branch: lyPalace,
		birthHourZhi,
		starPalaceById,
		config: cfg,
	});

	// 5. 流日（从流月命宫顺数农历日）
	const lrPalace = z12(lyPalace + lDay - 1);
	const liuRi = buildFortuneLayer({
		mingGong: lrPalace,
		siHuaStem: lrGan,
		starStem: lrGan,
		branch: lrZhi,
		birthHourZhi,
		starPalaceById,
		config: cfg,
	});

	// 6. 流时（从流日命宫顺数时支）
	const lsPalace = z12(lrPalace + tHourZhi);
	const liuShi = buildFortuneLayer({
		mingGong: lsPalace,
		siHuaStem: lsGan,
		starStem: lsGan,
		branch: tHourZhi,
		birthHourZhi,
		starPalaceById,
		config: cfg,
	});

	return {
		targetLunar: {
			year: lYear,
			month: lMonth,
			isLeapMonth,
			day: lDay,
			hourZhi: tHourZhi,
			yearGan: lnGan,
			yearZhi: lnZhi,
			monthGan: lyGan,
			dayGan: lrGan,
			dayZhi: lrZhi,
			hourGan: lsGan,
			nominalAge,
		},
		isTongXian,
		currentDaXian,
		daXian,
		xiaoXian,
		liuNian,
		liuYue,
		liuRi,
		liuShi,
		liuNianSuiQian: placeSuiQian12(lnZhi),
		liuNianJiangQian: placeJiangQian12(lnZhi),
		liuNianBoShi: placeBoShi12(lnGan, chart.yearGan, chart.gender),
	};
}

/** 渲染排盘结果为结构化可读文本（调试与对比用）。
 * @param chart - 本命盘对象。
 * @param fortune - 可选运限快照。
 * @returns 多行文本。
 */
export function renderChart(chart: WenmoChart, fortune?: WenmoFortuneSnapshot): string {
	const siHuaTag: Record<SiHuaKind, string> = { lu: "禄", quan: "权", ke: "科", ji: "忌" };
	const { calendar } = chart;
	const lines: string[] = [
		`公历: ${calendar.solarYear}-${String(calendar.solarMonth).padStart(2, "0")}-${String(calendar.solarDay).padStart(2, "0")} ${String(calendar.solarHour).padStart(2, "0")}:${String(calendar.solarMinute).padStart(2, "0")} (${DI_ZHI[calendar.hourZhi]}时${calendar.isLateZi ? "·晚子" : ""})`,
		`农历: ${calendar.lunarYear}年${calendar.isLeapMonth ? "闰" : ""}${calendar.lunarMonthRaw}月${calendar.lunarDay}日 (${TIAN_GAN[chart.yearGan]}${DI_ZHI[chart.yearZhi]}年 ${chart.isYangYear ? "阳" : "阴"}${chart.gender === "male" ? "男" : "女"})`,
		`五行局: ${WU_XING_JU[chart.wuXingJu]}  命宫: ${DI_ZHI[chart.mingGong]}  身宫: ${DI_ZHI[chart.shenGong]}  命主: ${chart.mingZhu}  身主: ${chart.shenZhu}  斗君: ${DI_ZHI[chart.ziNianDouJun]}`,
		`生年四化(${TIAN_GAN[chart.siHua.stem]}): ${chart.siHua.lu.starName}禄(${DI_ZHI[chart.siHua.lu.palace]}) ${chart.siHua.quan.starName}权(${DI_ZHI[chart.siHua.quan.palace]}) ${chart.siHua.ke.starName}科(${DI_ZHI[chart.siHua.ke.palace]}) ${chart.siHua.ji.starName}忌(${DI_ZHI[chart.siHua.ji.palace]})`,
		"",
	];

	for (const p of chart.palaces) {
		const fmtStar = (s: StarPlacement) => {
			const br = s.brightness ? `[${s.brightness}]` : "";
			const sh = s.natalSiHua ? `化${siHuaTag[s.natalSiHua]}` : "";
			const sub = s.isSecondary ? "(副)" : "";
			return `${s.name}${sub}${br}${sh}`;
		};
		const majors = p.stars
			.filter(s => s.category === "major")
			.map(fmtStar)
			.join(" ");
		const aux = p.stars
			.filter(s => s.category === "auxiliary")
			.map(fmtStar)
			.join(" ");
		const minors = p.stars
			.filter(s => s.category === "minor")
			.map(fmtStar)
			.join(" ");
		const shenTag = p.isShenGong ? "[身]" : "";
		lines.push(
			`${TIAN_GAN[p.stem]}${DI_ZHI[p.branch]} ${p.label}${shenTag} [${p.daXianStart}-${p.daXianEnd}] (${p.changSheng}/${p.boShi}/${p.suiQian}/${p.jiangQian})`
		);
		lines.push(`  主: ${majors || "空宫"} | 辅: ${aux || "-"}`);
		lines.push(`  杂: ${minors || "-"}`);
	}

	if (fortune) {
		const tl = fortune.targetLunar;
		lines.push("");
		lines.push(
			`运限(${tl.year}年${tl.isLeapMonth ? "闰" : ""}${tl.month}月${tl.day}日 ${DI_ZHI[tl.hourZhi]}时, 虚岁${tl.nominalAge}):`
		);
		const fmtLayer = (title: string, l: FortunePeriodLayer) =>
			`  ${title}: 命在${DI_ZHI[l.mingGong]} 四化(${TIAN_GAN[l.siHua.stem]})=${l.siHua.lu.starName}禄/${l.siHua.quan.starName}权/${l.siHua.ke.starName}科/${l.siHua.ji.starName}忌`;
		lines.push(
			fmtLayer(
				fortune.isTongXian
					? "童限"
					: `大限[${fortune.currentDaXian!.ageStart}-${fortune.currentDaXian!.ageEnd}]`,
				fortune.daXian
			)
		);
		lines.push(fmtLayer("小限", fortune.xiaoXian));
		lines.push(fmtLayer("流年", fortune.liuNian));
		lines.push(fmtLayer("流月", fortune.liuYue));
		lines.push(fmtLayer("流日", fortune.liuRi));
		lines.push(fmtLayer("流时", fortune.liuShi));
	}

	return lines.join("\n");
}
