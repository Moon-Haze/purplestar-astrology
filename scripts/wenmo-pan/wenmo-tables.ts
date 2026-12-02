/**
 * @file 文墨天机排盘数据表（PC 2.0.15 / APK 2.5.26 逆向提取并三方对拍）。
 * @packageDocumentation
 */

import { SB_BY_SCHOOL, NUM_TO_CN_BY_SCHOOL, type BrightnessSchool } from "../data/wenmo-tables";

export { SB_BY_SCHOOL, NUM_TO_CN_BY_SCHOOL, type BrightnessSchool };

/** 文墨内部星 ID → 星名（83 项，索引 0 留空，对齐 PC `stars_CHS_clean`）。 */
export const WENMO_STARS: readonly string[] = [
	"",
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
	"文昌",
	"文曲",
	"左辅",
	"右弼",
	"天魁",
	"天钺",
	"禄存",
	"天马",
	"火星",
	"铃星",
	"擎羊",
	"陀罗",
	"地空",
	"地劫",
	"天福",
	"天官",
	"天刑",
	"八座",
	"三台",
	"天才",
	"天月",
	"天巫",
	"天空",
	"天姚",
	"天哭",
	"天喜",
	"天虚",
	"天贵",
	"天寿",
	"天厨",
	"天德",
	"月德",
	"台辅",
	"孤辰",
	"咸池",
	"封诰",
	"红鸾",
	"恩光",
	"破碎",
	"阴煞",
	"华盖",
	"解神",
	"寡宿",
	"凤阁",
	"蜚廉",
	"龙池",
	"力士",
	"大耗",
	"小耗",
	"天使",
	"天伤",
	"伏兵",
	"旬中",
	"官符",
	"空亡",
	"青龙",
	"奏书",
	"飞廉",
	"病符",
	"将军",
	"博士",
	"喜神",
	"截空",
	"旬空",
	"年解",
	"劫煞",
	"龙德",
	"咸池",
];

/** 十天干（0=甲 .. 9=癸）。 */
export const TIAN_GAN = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"] as const;

/** 十二地支（0=子 .. 11=亥）。 */
export const DI_ZHI = [
	"子",
	"丑",
	"寅",
	"卯",
	"辰",
	"巳",
	"午",
	"未",
	"申",
	"酉",
	"戌",
	"亥",
] as const;

/** 五行局名（按局数 2..6 索引）。 */
export const WU_XING_JU = ["", "", "水二局", "木三局", "金四局", "土五局", "火六局"] as const;

/** 本命十二宫名（命宫起逆行，0=命宫 .. 11=父母宫）。 */
export const PALACE_NAMES = [
	"命宫",
	"兄弟宫",
	"夫妻宫",
	"子女宫",
	"财帛宫",
	"疾厄宫",
	"迁移宫",
	"交友宫",
	"官禄宫",
	"田宅宫",
	"福德宫",
	"父母宫",
] as const;

/** 四化名（0=禄, 1=权, 2=科, 3=忌）。 */
export const SIHUA_NAMES = ["禄", "权", "科", "忌"] as const;

/** 长生十二神（0..11）。 */
export const CHANGSHENG_12 = [
	"长生",
	"沐浴",
	"冠带",
	"临官",
	"帝旺",
	"衰",
	"病",
	"死",
	"墓",
	"绝",
	"胎",
	"养",
] as const;

/** 博士十二神（0..11，对齐 `_SETSSL_CHS`）。 */
export const BOSHI_12 = [
	"博士",
	"力士",
	"青龙",
	"小耗",
	"将军",
	"奏书",
	"飞廉",
	"喜神",
	"病符",
	"大耗",
	"伏兵",
	"官符",
] as const;

/** 岁前十二神（0..11，对齐 `_LNSQX_CHS`）。 */
export const SUIQIAN_12 = [
	"岁建",
	"晦气",
	"丧门",
	"贯索",
	"官符",
	"小耗",
	"岁破",
	"龙德",
	"白虎",
	"天德",
	"吊客",
	"病符",
] as const;

/** 将前十二神（0..11，对齐 `_LNJQX_CHS`）。 */
export const JIANGQIAN_12 = [
	"将星",
	"攀鞍",
	"岁驿",
	"息神",
	"华盖",
	"劫煞",
	"灾煞",
	"天煞",
	"指背",
	"咸池",
	"月煞",
	"亡神",
] as const;

/** 运限流曜十二星名（1..12 对齐 `_YY_CHS` / `_LY_CHS` 等）。 */
export const LIUYAO_NAMES = [
	"",
	"昌",
	"曲",
	"魁",
	"钺",
	"羊",
	"陀",
	"禄",
	"鸾",
	"喜",
	"马",
	"火",
	"铃",
] as const;

/** 六十甲子纳音名（30 组，每两干支共用一组）。 */
export const NAYIN_NAMES = [
	"海中金",
	"炉中火",
	"大林木",
	"路旁土",
	"剑锋金",
	"山头火",
	"涧下水",
	"城头土",
	"白蜡金",
	"杨柳木",
	"泉中水",
	"屋上土",
	"霹雳火",
	"松柏木",
	"长流水",
	"砂石金",
	"山下火",
	"平地木",
	"壁上土",
	"金箔金",
	"覆灯火",
	"天河水",
	"大驿土",
	"钗钏金",
	"桑柘木",
	"大溪水",
	"沙中土",
	"天上火",
	"石榴木",
	"大海水",
] as const;

/** 单干四化星 ID 四元组：[禄, 权, 科, 忌]。 */
export type SiHuaTuple = readonly [number, number, number, number];

/** 默认十干四化星 ID 表（0=甲 .. 9=癸，对齐 `_AX_SHB_ARR`）。 */
export const SIHUA_BASE: readonly SiHuaTuple[] = [
	[6, 14, 4, 3], // 甲：廉破武阳
	[2, 12, 1, 8], // 乙：机梁紫阴
	[5, 2, 15, 6], // 丙：同机昌廉
	[8, 5, 2, 10], // 丁：阴同机巨
	[9, 8, 18, 2], // 戊：贪阴弼机
	[4, 9, 12, 16], // 己：武贪梁曲
	[3, 4, 8, 5], // 庚：阳武阴同
	[10, 3, 16, 15], // 辛：巨阳曲昌
	[12, 1, 17, 4], // 壬：梁紫辅武
	[14, 10, 8, 9], // 癸：破巨阴贪
];

/** 六干四化可配置变体（键为配置档位号 1..5，对齐 `GlobalConsts`）。 */
export const SIHUA_VARIANTS = {
	jia: {
		1: [6, 14, 4, 3] as SiHuaTuple, // 廉破武阳（默认）
		2: [6, 14, 16, 3] as SiHuaTuple, // 廉破曲阳
	},
	wu: {
		1: [9, 8, 18, 2] as SiHuaTuple, // 贪阴弼机（默认）
		2: [9, 8, 3, 2] as SiHuaTuple, // 贪阴阳机
	},
	geng: {
		1: [3, 4, 8, 5] as SiHuaTuple, // 阳武阴同（默认）
		2: [3, 4, 5, 8] as SiHuaTuple, // 阳武同阴
		3: [3, 4, 7, 5] as SiHuaTuple, // 阳武府同
		4: [3, 4, 7, 11] as SiHuaTuple, // 阳武府相
		5: [3, 4, 5, 11] as SiHuaTuple, // 阳武同相
	},
	xin: {
		1: [10, 3, 16, 15] as SiHuaTuple, // 巨阳曲昌（默认）
		2: [10, 3, 4, 15] as SiHuaTuple, // 巨阳武昌
	},
	ren: {
		1: [12, 1, 17, 4] as SiHuaTuple, // 梁紫辅武（默认）
		2: [12, 1, 7, 4] as SiHuaTuple, // 梁紫府武
		3: [12, 1, 11, 4] as SiHuaTuple, // 梁紫相武
	},
	gui: {
		1: [14, 10, 8, 9] as SiHuaTuple, // 破巨阴贪（默认）
		2: [14, 10, 3, 9] as SiHuaTuple, // 破巨阳贪
	},
} as const;

/** 天魁天钺四套配置表（按年干 0..9，元素为 0-based [魁支, 钺支]）。 */
export const KUI_YUE_TABLES: Record<1 | 2 | 3 | 4, readonly (readonly [number, number])[]> = {
	1: [
		[1, 7],
		[0, 8],
		[11, 9],
		[11, 9],
		[1, 7],
		[0, 8],
		[1, 7],
		[2, 6],
		[3, 5],
		[3, 5],
	],
	2: [
		[1, 7],
		[0, 8],
		[11, 9],
		[11, 9],
		[1, 7],
		[0, 8],
		[6, 2],
		[6, 2],
		[5, 3],
		[5, 3],
	],
	3: [
		[1, 7],
		[0, 8],
		[11, 9],
		[11, 9],
		[1, 7],
		[0, 8],
		[2, 6],
		[2, 6],
		[5, 3],
		[5, 3],
	],
	4: [
		[1, 7],
		[0, 8],
		[11, 9],
		[11, 9],
		[1, 7],
		[0, 8],
		[1, 7],
		[6, 2],
		[3, 5],
		[3, 5],
	],
};

/** 禄存落宫（年干 0..9 → 0-based 地支，对齐 `_AX_LC_ARR`）。 */
export const LU_CUN_TABLE: readonly number[] = [2, 3, 5, 6, 5, 6, 8, 9, 11, 0];

/** 天马落宫（年支/月支 0..11 → 0-based 地支，对齐 `_AX_TM_ARR`）。 */
export const TIAN_MA_TABLE: readonly number[] = [2, 11, 8, 5, 2, 11, 8, 5, 2, 11, 8, 5];

/** 火星/铃星起宫（年支 0..11 → 0-based [火起支, 铃起支]，对齐 `_AX_HL_ARR`）。 */
export const HUO_LING_BASE: readonly (readonly [number, number])[] = [
	[2, 10],
	[3, 10],
	[1, 3],
	[9, 10],
	[2, 10],
	[3, 10],
	[1, 3],
	[9, 10],
	[2, 10],
	[3, 10],
	[1, 3],
	[9, 10],
];

/** 流昌落宫（天干 0..9 → 0-based 地支，对齐 `_AX_LIUCHANG_ARR`）。 */
export const LIU_CHANG_TABLE: readonly number[] = [5, 6, 8, 9, 8, 9, 11, 0, 2, 3];

/** 流曲落宫（天干 0..9 → 0-based 地支，对齐 `_AX_LIUQU_ARR`）。 */
export const LIU_QU_TABLE: readonly number[] = [9, 8, 6, 5, 6, 5, 3, 2, 0, 11];

/** 天官/天福落宫（年干 0..9 → 0-based [天官支, 天福支]，对齐 `_AX_FG_ARR`）。 */
export const GUAN_FU_TABLE: readonly (readonly [number, number])[] = [
	[7, 9],
	[4, 8],
	[5, 0],
	[2, 11],
	[3, 3],
	[9, 2],
	[11, 6],
	[9, 5],
	[10, 6],
	[6, 5],
];

/** 天厨落宫（年干 0..9 → 0-based 地支，对齐 `_AX_TC_ARR`）。 */
export const TIAN_CHU_TABLE: readonly number[] = [5, 6, 0, 5, 6, 8, 2, 6, 9, 11];

/** 孤辰/寡宿落宫（年支 0..11 → 0-based [孤辰支, 寡宿支]，对齐 `_AX_GG_ARR`）。 */
export const GU_GUA_TABLE: readonly (readonly [number, number])[] = [
	[2, 10],
	[2, 10],
	[5, 1],
	[5, 1],
	[5, 1],
	[8, 4],
	[8, 4],
	[8, 4],
	[11, 7],
	[11, 7],
	[11, 7],
	[2, 10],
];

/** 破碎落宫（年支 0..11 → 0-based 地支，对齐 `_AX_PS_ARR`）。 */
export const PO_SUI_TABLE: readonly number[] = [5, 1, 9, 5, 1, 9, 5, 1, 9, 5, 1, 9];

/** 蜚廉落宫（年支 0..11 → 0-based 地支，对齐 `_AX_FL_ARR`）。 */
export const FEI_LIAN_TABLE: readonly number[] = [8, 9, 10, 5, 6, 7, 2, 3, 4, 11, 0, 1];

/** 华盖落宫（年支 0..11 → 0-based 地支，对齐 `_AX_HG_ARR`）。 */
export const HUA_GAI_TABLE: readonly number[] = [4, 1, 10, 7, 4, 1, 10, 7, 4, 1, 10, 7];

/** 咸池落宫（年支 0..11 → 0-based 地支，对齐 `_AX_XC_ARR`）。 */
export const XIAN_CHI_TABLE: readonly number[] = [9, 6, 3, 0, 9, 6, 3, 0, 9, 6, 3, 0];

/** 阴煞落宫（农历月 1..12 → 0-based 地支，对齐 `_AX_YS_ARR`）。 */
export const YIN_SHA_TABLE: readonly number[] = [0, 2, 0, 10, 8, 6, 4, 2, 0, 10, 8, 6, 4];

/** 天月落宫（农历月 1..12 → 0-based 地支，对齐 `_AX_TY_ARR`）。 */
export const TIAN_YUE_TABLE: readonly number[] = [0, 10, 5, 4, 2, 7, 3, 11, 7, 2, 6, 10, 2];

/** 天巫落宫（农历月 1..12 → 0-based 地支，对齐 `_AX_TW_ARR`）。 */
export const TIAN_WU_TABLE: readonly number[] = [0, 5, 8, 2, 11, 5, 8, 2, 11, 5, 8, 2, 11];

/** 解神（月解）落宫（农历月 1..12 → 0-based 地支，对齐 `_AX_JS_ARR`）。 */
export const JIE_SHEN_TABLE: readonly number[] = [0, 8, 8, 10, 10, 0, 0, 2, 2, 4, 4, 6, 6];

/** 截空单星口径 1（年干 0..9 → 0-based 地支，对齐 `_AX_JK_ARR1`）。 */
export const JIE_KONG_1: readonly number[] = [8, 6, 4, 2, 0, 9, 7, 5, 3, 1];

/** 截空双星口径 2（年干 0..9 → 0-based [正截空, 副截空]，对齐 `_AX_JK_ARR2`）。 */
export const JIE_KONG_2: readonly (readonly [number, number])[] = [
	[8, 9],
	[7, 6],
	[4, 5],
	[3, 2],
	[0, 1],
	[9, 8],
	[6, 7],
	[5, 4],
	[2, 3],
	[1, 0],
];

/** 截空单星口径 3（年干 0..9 → 0-based 地支，对齐 `_AX_JK_ARR3`）。 */
export const JIE_KONG_3: readonly number[] = [8, 6, 4, 2, 10, 9, 7, 5, 3, 11];

/** 小限起宫（年支 0..11 → 0-based 地支，对齐 `_AX_XIAOXIAN_ARR`）。 */
export const XIAOXIAN_START: readonly number[] = [10, 7, 4, 1, 10, 7, 4, 1, 10, 7, 4, 1];

/** 童限 1~5 岁对应本命宫位序号（1=命, 5=财, 6=疾, 3=夫, 10=福，0-based 为 0/4/5/2/9；对齐 `_TXMG`）。 */
export const TONGXIAN_PALACE_OFFSETS: readonly number[] = [-1, 0, 4, 5, 2, 9];

/** 五行局查表矩阵：[年干五合组 0..4][命宫支对组 0..5] → 局数 2..6（对齐 `_AX_WXJS_ARR`）。 */
export const WXJS_MATRIX: readonly (readonly number[])[] = [
	[2, 6, 3, 5, 4, 6],
	[6, 5, 4, 3, 2, 5],
	[5, 3, 2, 4, 6, 3],
	[3, 4, 6, 2, 5, 4],
	[4, 2, 5, 6, 3, 2],
];

/** 命主星 ID（按地支 0..11 索引，对齐 `_MZX_ARR`）。 */
export const MING_ZHU_TABLE: readonly number[] = [9, 10, 21, 16, 6, 4, 14, 4, 6, 16, 21, 10];

/** 身主星 ID（按年支 0..11 索引，对齐 `_SZX_ARR`）。 */
export const SHEN_ZHU_TABLE: readonly number[] = [23, 11, 12, 5, 15, 2, 23, 11, 12, 5, 15, 2];

/** 长生十二神起始宫（按五行局 2..6，土五局默认同水二局申宫 8，可选火六局寅宫 2）。 */
export const CHANGSHENG_START_BY_JU: Readonly<Record<number, number>> = {
	2: 8, // 水二局：申
	3: 11, // 木三局：亥
	4: 5, // 金四局：巳
	5: 8, // 土五局：申（默认同水，cfg_ax_12cs2="2" 时为 2 寅）
	6: 2, // 火六局：寅
};

/**
 * 按流派与文墨星 ID 查亮度数值与中文档位。
 * @param school - 亮度流派（QS / ZZ / XD1 / XD2）。
 * @param starId - 文墨星 ID（1..82）。
 * @param branchIdx - 地支索引（0=子 .. 11=亥）。
 * @returns 亮度数值（0 表示无亮度）与中文档位（空串表示无）。
 */
export function lookupBrightness(
	school: BrightnessSchool,
	starId: number,
	branchIdx: number
): { level: number; label: string } {
	const level = SB_BY_SCHOOL[school][starId]?.[branchIdx + 1] ?? 0;
	const label = level > 0 ? (NUM_TO_CN_BY_SCHOOL[school][level] ?? "") : "";
	return { level, label };
}
