/**
 * @file 文墨天机排盘计算内核——纯函数安星、四化、十二神与六层运限计算。
 * @packageDocumentation
 *
 * 逐公式还原自 PC 2.0.15 反编译源码（`GlobalConsts.as` / `WenMoTianJiK...353419K.as`），
 * 并经 APK 2.5.26 交叉验证。内部全用 0-based 天干（0=甲..9=癸）与地支（0=子..11=亥）。
 */

import {
	WENMO_STARS,
	PALACE_NAMES,
	CHANGSHENG_12,
	BOSHI_12,
	SUIQIAN_12,
	JIANGQIAN_12,
	LIUYAO_NAMES,
	SIHUA_BASE,
	SIHUA_VARIANTS,
	KUI_YUE_TABLES,
	LU_CUN_TABLE,
	TIAN_MA_TABLE,
	HUO_LING_BASE,
	LIU_CHANG_TABLE,
	LIU_QU_TABLE,
	GUAN_FU_TABLE,
	TIAN_CHU_TABLE,
	GU_GUA_TABLE,
	PO_SUI_TABLE,
	FEI_LIAN_TABLE,
	HUA_GAI_TABLE,
	XIAN_CHI_TABLE,
	YIN_SHA_TABLE,
	TIAN_YUE_TABLE,
	TIAN_WU_TABLE,
	JIE_SHEN_TABLE,
	JIE_KONG_1,
	JIE_KONG_2,
	JIE_KONG_3,
	XIAOXIAN_START,
	TONGXIAN_PALACE_OFFSETS,
	WXJS_MATRIX,
	MING_ZHU_TABLE,
	SHEN_ZHU_TABLE,
	CHANGSHENG_START_BY_JU,
	lookupBrightness,
	type BrightnessSchool,
	type SiHuaTuple,
} from "./wenmo-tables";

// ── 基础类型 ──────────────────────────────────────────────────────────

/** 天干序号 0..9（0=甲 .. 9=癸）。 */
export type GanIndex = number;

/** 地支序号 0..11（0=子 .. 11=亥）。 */
export type ZhiIndex = number;

/** 宫位地支序号 0..11（0=子宫 .. 11=亥宫）。 */
export type PalaceIndex = number;

/** 星曜类别：主星 / 辅煞 / 杂曜。 */
export type StarCategory = "major" | "auxiliary" | "minor";

/** 四化类别。 */
export type SiHuaKind = "lu" | "quan" | "ke" | "ji";

/**
 * 文墨天机排盘流派配置（默认全对齐 PC 2.0.15 `GlobalVars` 默认档位，亮度默认 XD2）。
 */
export interface WenmoConfig {
	/** 亮度流派（默认 `"XD2"`，PC 出厂配置 1=QS / 2=ZZ / 3=XD1 / 4=XD2）。 */
	brightnessSchool?: BrightnessSchool;
	/** 甲干四化（1=廉破武阳默认, 2=廉破曲阳）。 */
	siHuaJia?: 1 | 2;
	/** 戊干四化（1=贪阴弼机默认, 2=贪阴阳机）。 */
	siHuaWu?: 1 | 2;
	/** 庚干四化（1=阳武阴同默认, 2=阳武同阴, 3=阳武府同, 4=阳武府相, 5=阳武同相）。 */
	siHuaGeng?: 1 | 2 | 3 | 4 | 5;
	/** 辛干四化（1=巨阳曲昌默认, 2=巨阳武昌）。 */
	siHuaXin?: 1 | 2;
	/** 壬干四化（1=梁紫辅武默认, 2=梁紫府武, 3=梁紫相武）。 */
	siHuaRen?: 1 | 2 | 3;
	/** 癸干四化（1=破巨阴贪默认, 2=破巨阳贪）。 */
	siHuaGui?: 1 | 2;
	/** 魁钺表档位（1..4，默认 1）。 */
	kuiYue?: 1 | 2 | 3 | 4;
	/** 截空/旬空口径（1=单星, 2=正副双星默认, 3=单星变体）。 */
	jieXunKong?: 1 | 2 | 3;
	/** 天空口径（1=年支前一位默认, 2=年支+时支）。 */
	tianKong?: 1 | 2;
	/** 天伤天使口径（1=固定友伤疾使默认, 2=阴男阳女互换）。 */
	tianShangShi?: 1 | 2;
	/** 长生十二神顺逆（1=阳男阴女顺/阴男阳女逆默认, 2=一律顺行）。 */
	changShengDir?: 1 | 2;
	/** 长生十二神土五局起宫（1=同水二局申宫默认, 2=同火六局寅宫）。 */
	changShengEarth?: 1 | 2;
	/** 命主星口径（1=按命宫支默认, 2=按生年支）。 */
	mingZhuMode?: 1 | 2;
	/** 天马口径（`"year"`=年马默认, `"month"`=月马）。 */
	tianMaMode?: "year" | "month";
	/** 流年四化取干（1=流年天干默认, 2=流年命宫宫干）。 */
	liuNianSiHua?: 1 | 2;
	/** 闰月处理口径（`"current"`=按本月, `"next"`=按下月, `"mid15"`=十五前本月/十五后下月默认）。 */
	leapMonthMode?: "current" | "next" | "mid15";
	/** 晚子时（23:00-23:59）处理（`"nextDay"`=作次日子时默认, `"sameDay"`=作当日子时）。 */
	lateZiMode?: "nextDay" | "sameDay";
}

/** 规范化后的全量配置。 */
export type ResolvedWenmoConfig = Required<WenmoConfig>;

/** 默认配置。 */
export const DEFAULT_WENMO_CONFIG: ResolvedWenmoConfig = {
	brightnessSchool: "XD2",
	siHuaJia: 1,
	siHuaWu: 1,
	siHuaGeng: 1,
	siHuaXin: 1,
	siHuaRen: 1,
	siHuaGui: 1,
	kuiYue: 1,
	jieXunKong: 2,
	tianKong: 1,
	tianShangShi: 1,
	changShengDir: 1,
	changShengEarth: 1,
	mingZhuMode: 1,
	tianMaMode: "year",
	liuNianSiHua: 1,
	leapMonthMode: "mid15",
	lateZiMode: "nextDay",
};

/** 补齐缺省配置项。
 * @param cfg - 调用方可选配置。
 * @returns 全量配置对象。
 */
export function resolveConfig(cfg?: WenmoConfig): ResolvedWenmoConfig {
	return { ...DEFAULT_WENMO_CONFIG, ...cfg };
}

/** 出生信息输入（公历或农历）。 */
export interface BirthInput {
	/** 公历年（如 1990）。 */
	year: number;
	/** 公历月 1..12。 */
	month: number;
	/** 公历日 1..31。 */
	day: number;
	/** 公历时 0..23。 */
	hour: number;
	/** 公历分 0..59（默认 0）。 */
	minute?: number;
	/** 性别。 */
	gender: "male" | "female";
	/** 经度（可选，开启 `useTrueSolar` 时按 `(longitude - 120) * 4` 分钟校正）。 */
	longitude?: number;
	/** 是否按经度启用真太阳时校正（默认 false）。 */
	useTrueSolar?: boolean;
	/** 流派配置（可选）。 */
	config?: WenmoConfig;
}

/** 单颗星在盘中的位置与属性。 */
export interface StarPlacement {
	/** 文墨星 ID（1..82）。 */
	id: number;
	/** 星名。 */
	name: string;
	/** 星曜类别。 */
	category: StarCategory;
	/** 所在宫支序 0..11。 */
	palace: PalaceIndex;
	/** 亮度数值（0=无亮度，1..7 或 1..5 视流派）。 */
	brightnessLevel: number;
	/** 亮度中文（空串表示无亮度）。 */
	brightness: string;
	/** 副星标记（正副截空/旬空中的副星为 true）。 */
	isSecondary?: boolean;
	/** 生年四化标记（若有）。 */
	natalSiHua?: SiHuaKind;
}

/** 一层四化的四星映射。 */
export interface SiHuaLayer {
	/** 触发本层四化的天干（0..9）。 */
	stem: GanIndex;
	/** 禄星 ID / 名称 / 落宫。 */
	lu: { starId: number; starName: string; palace: PalaceIndex };
	/** 权星 ID / 名称 / 落宫。 */
	quan: { starId: number; starName: string; palace: PalaceIndex };
	/** 科星 ID / 名称 / 落宫。 */
	ke: { starId: number; starName: string; palace: PalaceIndex };
	/** 忌星 ID / 名称 / 落宫。 */
	ji: { starId: number; starName: string; palace: PalaceIndex };
}

/** 单个大限区间信息。 */
export interface DaXianItem {
	/** 大限序 1..12（1 为首限）。 */
	index: number;
	/** 大限命宫地支 0..11。 */
	palace: PalaceIndex;
	/** 大限宫干 0..9。 */
	stem: GanIndex;
	/** 起始虚岁（等于五行局数 + 10*(index-1)）。 */
	ageStart: number;
	/** 结束虚岁。 */
	ageEnd: number;
	/** 对应公历起始年（基于出生农历年）。 */
	yearStart: number;
	/** 对应公历结束年。 */
	yearEnd: number;
}

/** 单个宫位完整信息。 */
export interface PalaceInfo {
	/** 宫地支 0..11（子=0 .. 亥=11）。 */
	branch: ZhiIndex;
	/** 宫天干 0..9（五虎遁）。 */
	stem: GanIndex;
	/** 本命宫名（命宫 .. 父母宫）。 */
	label: string;
	/** 本命宫位序 0..11（0=命宫, 1=兄弟宫 .. 11=父母宫）。 */
	natalIndex: number;
	/** 是否为身宫。 */
	isShenGong: boolean;
	/** 大限起始虚岁。 */
	daXianStart: number;
	/** 大限结束虚岁。 */
	daXianEnd: number;
	/** 小限虚岁序列（前 5 个周期，如 [1,13,25,37,49]）。 */
	xiaoXianAges: number[];
	/** 本宫全部星曜（主星 → 辅煞 → 杂曜）。 */
	stars: StarPlacement[];
	/** 长生十二神。 */
	changSheng: string;
	/** 博士十二神。 */
	boShi: string;
	/** 生年岁前十二神。 */
	suiQian: string;
	/** 生年将前十二神。 */
	jiangQian: string;
}

/** 运限流曜条目。 */
export interface FortuneStar {
	/** 流曜编号 1..12（1昌 2曲 3魁 4钺 5羊 6陀 7禄 8鸾 9喜 10马 11火 12铃）。 */
	code: number;
	/** 短名（昌/曲/魁/钺/羊/陀/禄/鸾/喜/马/火/铃）。 */
	name: string;
	/** 落宫支序 0..11。 */
	palace: PalaceIndex;
}

/** 单层运限（大限/小限/流年/流月/流日/流时）快照。 */
export interface FortunePeriodLayer {
	/** 本层命宫支序 0..11。 */
	mingGong: PalaceIndex;
	/** 触发本层四化与干系流曜的天干 0..9。 */
	stem: GanIndex;
	/** 触发本层支系流曜的地支 0..11。 */
	branch: ZhiIndex;
	/** 12 宫在本层的宫名映射（按地支 0..11 索引）。 */
	palaceLabels: string[];
	/** 本层四化。 */
	siHua: SiHuaLayer;
	/** 本层流曜（12 颗）。 */
	stars: FortuneStar[];
}

/** 历法归一化信息。 */
export interface CalendarInfo {
	/** 公历年/月/日/时/分（经真太阳时校正后）。 */
	solarYear: number;
	solarMonth: number;
	solarDay: number;
	solarHour: number;
	solarMinute: number;
	/** 农历年。 */
	lunarYear: number;
	/** 原始农历月（1..12）。 */
	lunarMonthRaw: number;
	/** 排盘采用的农历月（经闰月口径折算，1..12）。 */
	lunarMonth: number;
	/** 是否闰月。 */
	isLeapMonth: boolean;
	/** 农历日（1..30）。 */
	lunarDay: number;
	/** 排盘用年干/年支（0-based）。 */
	yearGan: GanIndex;
	yearZhi: ZhiIndex;
	/** 时支（0..11）。 */
	hourZhi: ZhiIndex;
	/** 是否晚子时（23:00-23:59）。 */
	isLateZi: boolean;
}

/** 完整排盘结果。 */
export interface WenmoChart {
	/** 历法归一化信息。 */
	calendar: CalendarInfo;
	/** 生效配置。 */
	config: ResolvedWenmoConfig;
	/** 性别。 */
	gender: "male" | "female";
	/** 年干支 0-based。 */
	yearGan: GanIndex;
	yearZhi: ZhiIndex;
	/** 阳年为 true。 */
	isYangYear: boolean;
	/** 命宫支序 0..11。 */
	mingGong: PalaceIndex;
	/** 身宫支序 0..11。 */
	shenGong: PalaceIndex;
	/** 五行局数（2..6）。 */
	wuXingJu: number;
	/** 紫微落宫支序 0..11。 */
	ziweiPalace: PalaceIndex;
	/** 命主星名。 */
	mingZhu: string;
	/** 身主星名。 */
	shenZhu: string;
	/** 子年斗君支序 0..11。 */
	ziNianDouJun: PalaceIndex;
	/** 十二宫（按子=0 .. 亥=11 排序）。 */
	palaces: PalaceInfo[];
	/** 全盘原局星曜列表。 */
	allStars: StarPlacement[];
	/** 生年四化。 */
	siHua: SiHuaLayer;
	/** 命宫宫干四化。 */
	mingGongSiHua: SiHuaLayer;
	/** 12 步大限列表（第 1 限 .. 第 12 限）。 */
	daXianList: DaXianItem[];
}

// ── 模运算与基础干支工具 ───────────────────────────────────────────────

/** 模 12 归一到 0..11。
 * @param n - 任意整数。
 * @returns 0..11 的地支序。
 */
export function z12(n: number): PalaceIndex {
	return ((n % 12) + 12) % 12;
}

/** 模 10 归一到 0..9。
 * @param n - 任意整数。
 * @returns 0..9 的天干序。
 */
export function z10(n: number): GanIndex {
	return ((n % 10) + 10) % 10;
}

/** 年干阴阳判定（甲丙戊庚壬为阳）。
 * @param gan - 天干序 0..9。
 * @returns 阳干返回 true。
 */
export function isYangGan(gan: GanIndex): boolean {
	return gan % 2 === 0;
}

/** 顺逆行判定：阳男阴女顺行，阴男阳女逆行。
 * @param yearGan - 年干序 0..9。
 * @param gender - 性别。
 * @returns 顺行返回 true。
 */
export function isForwardDirection(yearGan: GanIndex, gender: "male" | "female"): boolean {
	return isYangGan(yearGan) === (gender === "male");
}

/** 五虎遁：年干 → 正月寅宫天干（0..9）。
 * @param yearGan - 年干序 0..9。
 * @returns 寅宫天干序 0..9。
 */
export function wuHuDun(yearGan: GanIndex): GanIndex {
	return ((yearGan % 5) * 2 + 2) % 10;
}

/** 计算十二宫天干（子与寅同干、丑与卯同干，寅起顺行）。
 * @param yearGan - 年干序 0..9。
 * @returns 长度为 12 的宫干数组（按子=0 .. 亥=11 索引）。
 */
export function calcPalaceStems(yearGan: GanIndex): GanIndex[] {
	const yinGan = wuHuDun(yearGan);
	const stems: GanIndex[] = new Array<number>(12);
	for (let b = 0; b < 12; b++) {
		stems[b] = (yinGan + ((b - 2 + 12) % 12)) % 10;
	}
	return stems;
}

// ── 命身 / 五行局 / 紫微 / 斗君 ───────────────────────────────────────

/** 安命宫：寅起正月顺数生月，再逆数生时。
 * @param lunarMonth - 农历月 1..12。
 * @param hourZhi - 时支序 0..11。
 * @returns 命宫支序 0..11。
 */
export function calcMingGong(lunarMonth: number, hourZhi: ZhiIndex): PalaceIndex {
	return z12(2 + lunarMonth - 1 - hourZhi);
}

/** 安身宫：寅起正月顺数生月，再顺数生时。
 * @param lunarMonth - 农历月 1..12。
 * @param hourZhi - 时支序 0..11。
 * @returns 身宫支序 0..11。
 */
export function calcShenGong(lunarMonth: number, hourZhi: ZhiIndex): PalaceIndex {
	return z12(2 + lunarMonth - 1 + hourZhi);
}

/** 定五行局（查 `_AX_WXJS_ARR`，与命宫纳音等价）。
 * @param yearGan - 年干序 0..9。
 * @param mingGong - 命宫支序 0..11。
 * @returns 五行局数（2/3/4/5/6）。
 */
export function calcWuXingJu(yearGan: GanIndex, mingGong: PalaceIndex): number {
	return WXJS_MATRIX[yearGan % 5][Math.floor(mingGong / 2)];
}

/** 安紫微星（文墨 `D58560A7...` 公式）。
 * @param lunarDay - 农历日 1..30。
 * @param ju - 五行局数 2..6。
 * @returns 紫微宫支序 0..11。
 */
export function calcZiweiPalace(lunarDay: number, ju: number): PalaceIndex {
	for (let k = 0; k <= ju; k++) {
		const total = lunarDay + k;
		if (total % ju !== 0) {
			continue;
		}
		const q = total / ju;
		if (k === 0) {
			return z12(2 + q - 1);
		}
		if (k % 2 === 1) {
			return z12(2 + q - k - 1);
		}
		return z12(2 + q + k - 1);
	}
	return 2;
}

/** 命主星名。
 * @param mingGong - 命宫支序 0..11。
 * @param yearZhi - 年支序 0..11。
 * @param mode - 1=按命宫支（默认），2=按年支。
 * @returns 命主星名。
 */
export function calcMingZhu(mingGong: PalaceIndex, yearZhi: ZhiIndex, mode: 1 | 2 = 1): string {
	const id = MING_ZHU_TABLE[mode === 1 ? mingGong : yearZhi];
	return WENMO_STARS[id] ?? "";
}

/** 身主星名（按生年支）。
 * @param yearZhi - 年支序 0..11。
 * @returns 身主星名。
 */
export function calcShenZhu(yearZhi: ZhiIndex): string {
	return WENMO_STARS[SHEN_ZHU_TABLE[yearZhi]] ?? "";
}

/** 子年斗君（从子宫逆数生月、再顺数生时，对齐 `_AX_ZNDJ_ARR`）。
 * @param lunarMonth - 农历月 1..12。
 * @param hourZhi - 时支序 0..11。
 * @returns 子年斗君支序 0..11。
 */
export function calcZiNianDouJun(lunarMonth: number, hourZhi: ZhiIndex): PalaceIndex {
	return z12(hourZhi - (lunarMonth - 1));
}

// ── 十四主星 ──────────────────────────────────────────────────────────

/** 安十四主星（紫微系 6 星 + 天府系 8 星）。
 * @param zw - 紫微所在宫支序 0..11。
 * @returns 14 主星 ID → 宫支序数组。
 */
export function placeMajorStars(zw: PalaceIndex): Array<{ id: number; palace: PalaceIndex }> {
	const tf = z12(4 - zw);
	return [
		{ id: 1, palace: zw },
		{ id: 2, palace: z12(zw - 1) },
		{ id: 3, palace: z12(zw - 3) },
		{ id: 4, palace: z12(zw - 4) },
		{ id: 5, palace: z12(zw - 5) },
		{ id: 6, palace: z12(zw - 8) },
		{ id: 7, palace: tf },
		{ id: 8, palace: z12(tf + 1) },
		{ id: 9, palace: z12(tf + 2) },
		{ id: 10, palace: z12(tf + 3) },
		{ id: 11, palace: z12(tf + 4) },
		{ id: 12, palace: z12(tf + 5) },
		{ id: 13, palace: z12(tf + 6) },
		{ id: 14, palace: z12(tf + 10) },
	];
}

// ── 十四辅煞星 ────────────────────────────────────────────────────────

/** 安左辅（17）、右弼（18）。
 * @param lunarMonth - 农历月 1..12。
 * @returns 左辅与右弼落宫。
 */
export function placeZuoYou(lunarMonth: number): { zuoFu: PalaceIndex; youBi: PalaceIndex } {
	return {
		zuoFu: z12(4 + lunarMonth - 1),
		youBi: z12(10 - lunarMonth + 1),
	};
}

/** 安文昌（15）、文曲（16）。
 * @param hourZhi - 时支序 0..11。
 * @returns 文昌与文曲落宫。
 */
export function placeWenChangWenQu(hourZhi: ZhiIndex): {
	wenChang: PalaceIndex;
	wenQu: PalaceIndex;
} {
	return {
		wenChang: z12(10 - hourZhi),
		wenQu: z12(4 + hourZhi),
	};
}

/** 安天魁（19）、天钺（20）。
 * @param yearGan - 年干序 0..9。
 * @param tableId - 魁钺档位 1..4。
 * @returns 天魁与天钺落宫。
 */
export function placeTianKuiYue(
	yearGan: GanIndex,
	tableId: 1 | 2 | 3 | 4 = 1
): { kui: PalaceIndex; yue: PalaceIndex } {
	const [kui, yue] = KUI_YUE_TABLES[tableId][yearGan];
	return { kui, yue };
}

/** 安禄存（21）、擎羊（25）、陀罗（26）。
 * @param yearGan - 年干序 0..9。
 * @returns 禄存、擎羊、陀罗落宫。
 */
export function placeLuCunQingTuo(yearGan: GanIndex): {
	luCun: PalaceIndex;
	qingYang: PalaceIndex;
	tuoLuo: PalaceIndex;
} {
	const luCun = LU_CUN_TABLE[yearGan];
	return { luCun, qingYang: z12(luCun + 1), tuoLuo: z12(luCun - 1) };
}

/** 安火星（23）、铃星（24）。
 * @param yearZhi - 年支序 0..11。
 * @param hourZhi - 时支序 0..11。
 * @returns 火星与铃星落宫。
 */
export function placeHuoLing(
	yearZhi: ZhiIndex,
	hourZhi: ZhiIndex
): { huo: PalaceIndex; ling: PalaceIndex } {
	const [baseHuo, baseLing] = HUO_LING_BASE[yearZhi];
	return { huo: z12(baseHuo + hourZhi), ling: z12(baseLing + hourZhi) };
}

/** 安地空（27）、地劫（28）。
 * @param hourZhi - 时支序 0..11。
 * @returns 地空与地劫落宫。
 */
export function placeDiKongJie(hourZhi: ZhiIndex): { kong: PalaceIndex; jie: PalaceIndex } {
	return { kong: z12(11 - hourZhi), jie: z12(11 + hourZhi) };
}

/** 安天马（22，支持年马与月马口径）。
 * @param yearZhi - 年支序 0..11。
 * @param lunarMonth - 农历月 1..12。
 * @param mode - `"year"` 或 `"month"`。
 * @returns 天马落宫。
 */
export function placeTianMa(
	yearZhi: ZhiIndex,
	lunarMonth: number,
	mode: "year" | "month" = "year"
): PalaceIndex {
	const zhi = mode === "month" ? z12(lunarMonth + 1) : yearZhi;
	return TIAN_MA_TABLE[zhi];
}

// ── 全部杂曜 ──────────────────────────────────────────────────────────

/** 杂曜原始放置条目。 */
export interface RawStarEntry {
	/** 文墨星 ID。 */
	id: number;
	/** 落宫支序 0..11。 */
	palace: PalaceIndex;
	/** 是否正副星中的副星（如副截空/副旬空）。 */
	isSecondary?: boolean;
}

/**
 * 安全部杂曜（逐条对齐 PC 2.0.15 `B0D46567...` 主流程）。
 * @param params - 排盘所需干支月日时及命身/辅星位置与配置。
 * @returns 全部杂曜列表。
 */
export function placeMinorStars(params: {
	yearGan: GanIndex;
	yearZhi: ZhiIndex;
	lunarMonth: number;
	lunarDay: number;
	hourZhi: ZhiIndex;
	gender: "male" | "female";
	mingGong: PalaceIndex;
	shenGong: PalaceIndex;
	zuoFu: PalaceIndex;
	youBi: PalaceIndex;
	wenChang: PalaceIndex;
	wenQu: PalaceIndex;
	config: ResolvedWenmoConfig;
}): RawStarEntry[] {
	const {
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
	} = params;
	const out: RawStarEntry[] = [];
	const push = (id: number, palace: PalaceIndex, isSecondary = false) => {
		out.push(isSecondary ? { id, palace, isSecondary } : { id, palace });
	};

	// 红鸾(51) / 天喜(40)
	const hongLuan = z12(3 - yearZhi);
	push(51, hongLuan);
	push(40, z12(hongLuan + 6));

	// 天刑(31) / 天姚(38)
	push(31, z12(9 + lunarMonth - 1));
	push(38, z12(1 + lunarMonth - 1));

	// 三台(33) / 八座(32)
	push(33, z12(zuoFu + lunarDay - 1));
	push(32, z12(youBi - lunarDay + 1));

	// 恩光(52) / 天贵(42)
	push(52, z12(wenChang + lunarDay - 2));
	push(42, z12(wenQu + lunarDay - 2));

	// 龙池(60) / 凤阁(58)
	push(60, z12(4 + yearZhi));
	push(58, z12(10 - yearZhi));

	// 天才(34) / 天寿(43)
	push(34, z12(mingGong + yearZhi));
	push(43, z12(shenGong + yearZhi));

	// 天官(30) / 天福(29)
	const [guan, fu] = GUAN_FU_TABLE[yearGan];
	push(30, guan);
	push(29, fu);

	// 天伤(65) / 天使(64)
	let shang = z12(mingGong + 5);
	let shi = z12(mingGong - 5);
	if (config.tianShangShi === 2 && !isForwardDirection(yearGan, gender)) {
		[shang, shi] = [shi, shang];
	}
	push(65, shang);
	push(64, shi);

	// 台辅(47) / 封诰(50)
	push(47, z12(6 + hourZhi));
	push(50, z12(2 + hourZhi));

	// 解神(56) / 天巫(36) / 天厨(44) / 天月(35) / 阴煞(54)
	push(56, JIE_SHEN_TABLE[lunarMonth]);
	push(36, TIAN_WU_TABLE[lunarMonth]);
	push(44, TIAN_CHU_TABLE[yearGan]);
	push(35, TIAN_YUE_TABLE[lunarMonth]);
	push(54, YIN_SHA_TABLE[lunarMonth]);

	// 截空(77)
	if (config.jieXunKong === 1) {
		push(77, JIE_KONG_1[yearGan]);
	} else if (config.jieXunKong === 2) {
		const [jkMain, jkSub] = JIE_KONG_2[yearGan];
		push(77, jkMain, false);
		push(77, jkSub, true);
	} else {
		push(77, JIE_KONG_3[yearGan]);
	}

	// 旬空(78)
	const xunDiff = z12(yearZhi - yearGan); // 0,2,4,6,8,10
	const xunYang = z12(xunDiff + 10);
	const xunYin = z12(xunDiff + 11);
	if (config.jieXunKong === 1) {
		push(78, xunYang);
	} else if (config.jieXunKong === 2) {
		if (isYangGan(yearGan)) {
			push(78, xunYang, false);
			push(78, xunYin, true);
		} else {
			push(78, xunYin, false);
			push(78, xunYang, true);
		}
	} else {
		push(78, isYangGan(yearGan) ? xunYin : xunYang);
	}

	// 天空(37)
	const tianKong = config.tianKong === 2 ? z12(yearZhi + 1 + hourZhi) : z12(yearZhi + 1);
	push(37, tianKong);

	// 天哭(39) / 天虚(41)
	push(39, z12(6 - yearZhi));
	push(41, z12(6 + yearZhi));

	// 孤辰(48) / 寡宿(57)
	const [gu, gua] = GU_GUA_TABLE[yearZhi];
	push(48, gu);
	push(57, gua);

	// 蜚廉(59) / 咸池(82) / 破碎(53)
	push(59, FEI_LIAN_TABLE[yearZhi]);
	push(82, XIAN_CHI_TABLE[yearZhi]);
	push(53, PO_SUI_TABLE[yearZhi]);

	// 大耗(62)：年支对宫，阳支顺一、阴支逆一
	const opp = z12(yearZhi + 6);
	push(62, yearZhi % 2 === 0 ? z12(opp + 1) : z12(opp - 1));

	// 年解(79)
	push(79, z12(10 - yearZhi));

	// 华盖(55) / 劫煞(80)
	const huaGai = HUA_GAI_TABLE[yearZhi];
	push(55, huaGai);
	push(80, z12(huaGai + 1));

	// 天德(45) / 月德(46) / 龙德(81)
	const tianDe = z12(yearZhi + 9);
	push(45, tianDe);
	push(46, z12(tianDe - 4));
	push(81, z12(yearZhi + 7));

	return out;
}

// ── 四组十二神 ────────────────────────────────────────────────────────

/** 长生十二神（返回按地支 0..11 索引的神名数组）。
 * @param wuXingJu - 五行局数 2..6。
 * @param yearGan - 年干序 0..9。
 * @param gender - 性别。
 * @param config - 生效配置。
 * @returns 长度为 12 的长生十二神名数组。
 */
export function placeChangSheng12(
	wuXingJu: number,
	yearGan: GanIndex,
	gender: "male" | "female",
	config: ResolvedWenmoConfig
): string[] {
	const start =
		wuXingJu === 5 && config.changShengEarth === 2
			? 2
			: (CHANGSHENG_START_BY_JU[wuXingJu] ?? 8);
	const forward = config.changShengDir === 2 ? true : isForwardDirection(yearGan, gender);
	const res = new Array<string>(12).fill("");
	for (let i = 0; i < 12; i++) {
		const pos = forward ? z12(start + i) : z12(start - i);
		res[pos] = CHANGSHENG_12[i];
	}
	return res;
}

/** 博士十二神（从禄存起，阳男阴女顺行、阴男阳女逆行）。
 * @param stem - 天干序 0..9（本命用年干，运限可用运干）。
 * @param yearGan - 生年干（决定顺逆）。
 * @param gender - 性别。
 * @returns 长度为 12 的博士十二神名数组。
 */
export function placeBoShi12(
	stem: GanIndex,
	yearGan: GanIndex,
	gender: "male" | "female"
): string[] {
	const start = LU_CUN_TABLE[stem];
	const forward = isForwardDirection(yearGan, gender);
	const res = new Array<string>(12).fill("");
	for (let i = 0; i < 12; i++) {
		const pos = forward ? z12(start + i) : z12(start - i);
		res[pos] = BOSHI_12[i];
	}
	return res;
}

/** 岁前十二神（从目标地支起岁建顺行）。
 * @param zhi - 地支序 0..11（本命用生年支，流年用流年支）。
 * @returns 长度为 12 的岁前十二神名数组。
 */
export function placeSuiQian12(zhi: ZhiIndex): string[] {
	const res = new Array<string>(12).fill("");
	for (let i = 0; i < 12; i++) {
		res[z12(zhi + i)] = SUIQIAN_12[i];
	}
	return res;
}

/** 将前十二神（三合旺位起将星顺行：申子辰→子、巳酉丑→酉、寅午戌→午、亥卯未→卯）。
 * @param zhi - 地支序 0..11。
 * @returns 长度为 12 的将前十二神名数组。
 */
export function placeJiangQian12(zhi: ZhiIndex): string[] {
	const start = [0, 9, 6, 3][zhi % 4];
	const res = new Array<string>(12).fill("");
	for (let i = 0; i < 12; i++) {
		res[z12(start + i)] = JIANGQIAN_12[i];
	}
	return res;
}

// ── 四化 ──────────────────────────────────────────────────────────────

/** 按配置生成十干四化星 ID 表。
 * @param config - 生效配置。
 * @returns 长度为 10 的四化星 ID 四元组表。
 */
export function resolveSiHuaTable(config: ResolvedWenmoConfig): SiHuaTuple[] {
	const table = SIHUA_BASE.slice();
	table[0] = SIHUA_VARIANTS.jia[config.siHuaJia];
	table[4] = SIHUA_VARIANTS.wu[config.siHuaWu];
	table[6] = SIHUA_VARIANTS.geng[config.siHuaGeng];
	table[7] = SIHUA_VARIANTS.xin[config.siHuaXin];
	table[8] = SIHUA_VARIANTS.ren[config.siHuaRen];
	table[9] = SIHUA_VARIANTS.gui[config.siHuaGui];
	return table;
}

/** 计算指定天干的四化落宫。
 * @param stem - 天干序 0..9。
 * @param starPalaceById - 文墨星 ID → 落宫支序映射。
 * @param config - 生效配置。
 * @returns 四化层结构。
 */
export function calcSiHuaForStem(
	stem: GanIndex,
	starPalaceById: ReadonlyMap<number, PalaceIndex>,
	config: ResolvedWenmoConfig
): SiHuaLayer {
	const [luId, quanId, keId, jiId] = resolveSiHuaTable(config)[z10(stem)];
	const entry = (starId: number) => ({
		starId,
		starName: WENMO_STARS[starId] ?? "",
		palace: starPalaceById.get(starId) ?? 0,
	});
	return {
		stem: z10(stem),
		lu: entry(luId),
		quan: entry(quanId),
		ke: entry(keId),
		ji: entry(jiId),
	};
}

// ── 宫名旋转工具 ──────────────────────────────────────────────────────

/** 从指定命宫起逆行排列十二宫名（索引为地支 0..11）。
 * @param mingGong - 该层命宫支序 0..11。
 * @returns 长度为 12 的宫名数组（按子=0 .. 亥=11 索引）。
 */
export function buildPalaceLabels(mingGong: PalaceIndex): string[] {
	const labels = new Array<string>(12).fill("");
	for (let i = 0; i < 12; i++) {
		labels[z12(mingGong - i)] = PALACE_NAMES[i];
	}
	return labels;
}

// ── 大限 / 童限 / 小限 / 流曜 ─────────────────────────────────────────

/**
 * 计算 12 步大限（阳男阴女顺行、阴男阳女逆行，起始虚岁 = 五行局数）。
 * @param params - 命宫、五行局、生年干、出生农历年、性别、十二宫干。
 * @returns 12 步大限列表。
 */
export function calcDaXianList(params: {
	mingGong: PalaceIndex;
	wuXingJu: number;
	yearGan: GanIndex;
	birthLunarYear: number;
	gender: "male" | "female";
	palaceStems: readonly GanIndex[];
}): DaXianItem[] {
	const { mingGong, wuXingJu, yearGan, birthLunarYear, gender, palaceStems } = params;
	const forward = isForwardDirection(yearGan, gender);
	const list: DaXianItem[] = [];
	for (let i = 0; i < 12; i++) {
		const palace = forward ? z12(mingGong + i) : z12(mingGong - i);
		const ageStart = wuXingJu + 10 * i;
		const ageEnd = ageStart + 9;
		const yearStart = birthLunarYear + ageStart - 1;
		list.push({
			index: i + 1,
			palace,
			stem: palaceStems[palace],
			ageStart,
			ageEnd,
			yearStart,
			yearEnd: yearStart + 9,
		});
	}
	return list;
}

/** 计算童限命宫（虚岁 1..wuXingJu-1，对应一命二财三疾四夫五福）。
 * @param mingGong - 本命命宫支序 0..11。
 * @param nominalAge - 虚岁（1..5）。
 * @returns 童限命宫支序，超范围返回 undefined。
 */
export function calcTongXianPalace(
	mingGong: PalaceIndex,
	nominalAge: number
): PalaceIndex | undefined {
	const offset = TONGXIAN_PALACE_OFFSETS[nominalAge];
	if (offset == null || offset < 0) {
		return undefined;
	}
	return z12(mingGong - offset);
}

/** 计算某虚岁的小限命宫（申子辰起戌、寅午戌起辰、巳酉丑起未、亥卯未起丑；男顺女逆）。
 * @param yearZhi - 生年支序 0..11。
 * @param gender - 性别。
 * @param nominalAge - 虚岁（>= 1）。
 * @returns 小限命宫支序 0..11。
 */
export function calcXiaoXianPalace(
	yearZhi: ZhiIndex,
	gender: "male" | "female",
	nominalAge: number
): PalaceIndex {
	const start = XIAOXIAN_START[yearZhi];
	const delta = nominalAge - 1;
	return gender === "male" ? z12(start + delta) : z12(start - delta);
}

/** 安运限 12 流曜（昌曲魁钺羊陀禄鸾喜马火铃）。
 * @param stem - 运限天干 0..9。
 * @param branch - 运限地支 0..11。
 * @param birthHourZhi - 本命生时地支 0..11（流火/流铃用）。
 * @param config - 生效配置。
 * @returns 12 颗流曜数组。
 */
export function placeFortuneStars(
	stem: GanIndex,
	branch: ZhiIndex,
	birthHourZhi: ZhiIndex,
	config: ResolvedWenmoConfig
): FortuneStar[] {
	const s = z10(stem);
	const b = z12(branch);
	const lu = LU_CUN_TABLE[s];
	const [kui, yue] = KUI_YUE_TABLES[config.kuiYue][s];
	const hong = z12(3 - b);
	const [baseHuo, baseLing] = HUO_LING_BASE[b];
	const items: Array<[number, PalaceIndex]> = [
		[1, LIU_CHANG_TABLE[s]],
		[2, LIU_QU_TABLE[s]],
		[3, kui],
		[4, yue],
		[5, z12(lu + 1)],
		[6, z12(lu - 1)],
		[7, lu],
		[8, hong],
		[9, z12(hong + 6)],
		[10, TIAN_MA_TABLE[b]],
		[11, z12(baseHuo + birthHourZhi)],
		[12, z12(baseLing + birthHourZhi)],
	];
	return items.map(([code, palace]) => ({ code, name: LIUYAO_NAMES[code], palace }));
}

/** 构建任意一层的运限快照（大限/小限/流年/流月/流日/流时通用）。
 * @param params - 该层命宫、四化天干、流曜干支、生时支、星位表与配置。
 * @returns 完整运限层快照。
 */
export function buildFortuneLayer(params: {
	mingGong: PalaceIndex;
	siHuaStem: GanIndex;
	starStem: GanIndex;
	branch: ZhiIndex;
	birthHourZhi: ZhiIndex;
	starPalaceById: ReadonlyMap<number, PalaceIndex>;
	config: ResolvedWenmoConfig;
}): FortunePeriodLayer {
	const { mingGong, siHuaStem, starStem, branch, birthHourZhi, starPalaceById, config } = params;
	return {
		mingGong,
		stem: z10(siHuaStem),
		branch: z12(branch),
		palaceLabels: buildPalaceLabels(mingGong),
		siHua: calcSiHuaForStem(siHuaStem, starPalaceById, config),
		stars: placeFortuneStars(starStem, branch, birthHourZhi, config),
	};
}

/** 从原始星列表生成带亮度的 `StarPlacement` 对象。
 * @param id - 文墨星 ID 1..82。
 * @param category - 星曜类别。
 * @param palace - 落宫支序 0..11。
 * @param school - 亮度流派。
 * @param isSecondary - 是否副星。
 * @returns 带亮度信息的 `StarPlacement`。
 */
export function makeStarPlacement(
	id: number,
	category: StarCategory,
	palace: PalaceIndex,
	school: BrightnessSchool,
	isSecondary = false
): StarPlacement {
	const { level, label } = lookupBrightness(school, id, palace);
	const item: StarPlacement = {
		id,
		name: WENMO_STARS[id] ?? "",
		category,
		palace,
		brightnessLevel: level,
		brightness: label,
	};
	if (isSecondary) {
		item.isSecondary = true;
	}
	return item;
}
