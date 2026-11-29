#!/usr/bin/env python3
"""紫微斗数安星核心 · 语言无关参考实现.

这是 algorithm-spec.md 第 4/5/6/7 节的可运行样板：只吃农历输入，不依赖任何历法库，
把「定命身宫 → 五行局 → 起紫微 → 铺十四主星 → 安十四辅星 → 安三十八杂曜 →
生年四化 → 排大限」这段纯算法走一遍。换任何语言照抄本文件的公式与常量即可，
历法换算那一层请用目标语言的成熟历法库。

用法：
    python3 ziwei_core_reference.py          # 跑内置的四张校准盘
    python3 ziwei_core_reference.py --demo    # 打印单盘的完整推导过程
"""

import sys

STEMS = "甲乙丙丁戊己庚辛壬癸"
BRANCHES = "子丑寅卯辰巳午未申酉戌亥"


def fix(n, m):
    """规整索引：把任意整数收进 0..m-1。"""
    return n % m


def fi(branch):
    """地支 → 宫序号（寅=0）：子=10 … 寅=0 … 亥=9。"""
    return fix(BRANCHES.index(branch) - 2, 12)


def tiger_rule(year_stem):
    """五虎遁：按生年干取寅宫天干。甲己丙、乙庚戊、丙辛庚、丁壬壬、戊癸甲。"""
    table = {"甲": "丙", "己": "丙", "乙": "戊", "庚": "戊",
             "丙": "庚", "辛": "庚", "丁": "壬", "壬": "壬",
             "戊": "甲", "癸": "甲"}
    return table[year_stem]


def five_elements(stem, branch):
    """纳音五行局。干数=⌊干序/2⌋+1，支数=⌊规整12(支序,6)/2⌋+1，和>5减5。"""
    stem_num = STEMS.index(stem) // 2 + 1
    branch_num = fix(BRANCHES.index(branch), 6) // 2 + 1
    total = stem_num + branch_num
    while total > 5:
        total -= 5
    return ["木三局", "金四局", "水二局", "火六局", "土五局"][total - 1]


ELEMENT_VALUE = {"水二局": 2, "木三局": 3, "金四局": 4, "土五局": 5, "火六局": 6}

# 生年四化：每个天干按【禄、权、科、忌】列出四颗星（iztro 默认表，即文墨口径）。
MUTAGEN = {
    "甲": ("廉贞", "破军", "武曲", "太阳"),
    "乙": ("天机", "天梁", "紫微", "太阴"),
    "丙": ("天同", "天机", "文昌", "廉贞"),
    "丁": ("太阴", "天同", "天机", "巨门"),
    "戊": ("贪狼", "太阴", "右弼", "天机"),
    "己": ("武曲", "贪狼", "天梁", "文曲"),
    "庚": ("太阳", "武曲", "太阴", "天同"),
    "辛": ("巨门", "太阳", "文曲", "文昌"),
    "壬": ("天梁", "紫微", "左辅", "武曲"),
    "癸": ("破军", "巨门", "太阴", "贪狼"),
}
MUTAGEN_GRADES = ("禄", "权", "科", "忌")

# 主星步长表：紫微系逆行、天府系顺行，下标即离锚点的步数，空串表示空宫跳过。
ZIWEI_GROUP = [("紫微", 0), ("天机", 1), ("", 2), ("太阳", 3), ("武曲", 4),
               ("天同", 5), ("", 6), ("", 7), ("廉贞", 8)]
TIANFU_GROUP = [("天府", 0), ("太阴", 1), ("贪狼", 2), ("巨门", 3), ("天相", 4),
                ("天梁", 5), ("七杀", 6), ("", 7), ("", 8), ("", 9), ("破军", 10)]


def ziwei_index(lunar_day, element):
    """起紫微：日数加偏移除局数整除为止，商取模，偏移偶顺奇逆。"""
    value = ELEMENT_VALUE[element]
    offset = -1
    while True:
        offset += 1
        quotient, remainder = divmod(lunar_day + offset, value)
        if remainder == 0:
            break
    quotient %= 12
    zeta = quotient - 1
    zeta += offset if offset % 2 == 0 else -offset
    return fix(zeta, 12)


def minor_stars(year_stem, year_branch, month_index, hour_index):
    """十四辅星落宫（宫序号寅=0）。month_index 是正月=0 的农历月序号。"""
    out = {}

    # 左辅：辰上顺数月；右弼：戌上逆数月
    out["左辅"] = fix(fi("辰") + month_index, 12)
    out["右弼"] = fix(fi("戌") - month_index, 12)

    # 文昌：戌上逆数时；文曲：辰上顺数时
    out["文昌"] = fix(fi("戌") - hour_index, 12)
    out["文曲"] = fix(fi("辰") + hour_index, 12)

    # 天魁天钺：按年干
    kuiyue = {
        "甲": ("丑", "未"), "戊": ("丑", "未"), "庚": ("丑", "未"),
        "乙": ("子", "申"), "己": ("子", "申"), "辛": ("午", "寅"),
        "丙": ("亥", "酉"), "丁": ("亥", "酉"), "壬": ("卯", "巳"), "癸": ("卯", "巳"),
    }
    kui, yue = kuiyue[year_stem]
    out["天魁"], out["天钺"] = fi(kui), fi(yue)

    # 禄存按年干，擎羊在禄前一宫、陀罗在禄后一宫
    lu_by_stem = {"甲": "寅", "乙": "卯", "丙": "巳", "戊": "巳", "丁": "午",
                  "己": "午", "庚": "申", "辛": "酉", "壬": "亥", "癸": "子"}
    lu = fi(lu_by_stem[year_stem])
    out["禄存"] = lu
    out["擎羊"] = fix(lu + 1, 12)
    out["陀罗"] = fix(lu - 1, 12)

    # 天马按年支三合：寅午戌→申、申子辰→寅、巳酉丑→亥、亥卯未→巳
    ma_by_branch = {"寅": "申", "午": "申", "戌": "申",
                    "申": "寅", "子": "寅", "辰": "寅",
                    "巳": "亥", "酉": "亥", "丑": "亥",
                    "亥": "巳", "卯": "巳", "未": "巳"}
    out["天马"] = fi(ma_by_branch[year_branch])

    # 地空地劫：亥上逆数时为空、顺数时为劫
    out["地空"] = fix(fi("亥") - hour_index, 12)
    out["地劫"] = fix(fi("亥") + hour_index, 12)

    # 火星铃星：先按年支定子时起点，再顺数到生时
    huoling = {
        "寅": ("丑", "卯"), "午": ("丑", "卯"), "戌": ("丑", "卯"),
        "申": ("寅", "戌"), "子": ("寅", "戌"), "辰": ("寅", "戌"),
        "巳": ("卯", "戌"), "酉": ("卯", "戌"), "丑": ("卯", "戌"),
        "亥": ("酉", "戌"), "卯": ("酉", "戌"), "未": ("酉", "戌"),
    }
    huo_start, ling_start = huoling[year_branch]
    out["火星"] = fix(fi(huo_start) + hour_index, 12)
    out["铃星"] = fix(fi(ling_start) + hour_index, 12)
    return out


def adjective_stars(lunar_month, lunar_day, year_stem, year_branch,
                    hour_index, soul, body):
    """三十八杂曜落宫（宫序号寅=0，通行版/非中州派）。

    按口诀的来源分四组：年系（看年干年支）、月系（看月）、日系（看日）、时系（看时）。
    raw = 地支原始序号（子=0…亥=11）；fi = 宫序号（寅=0）。两者不要混用。
    """
    out = {}
    raw_yb = BRANCHES.index(year_branch)          # 年支原始序号
    stem_idx = STEMS.index(year_stem)             # 年干序号
    yinyang = raw_yb % 2                          # 年支阴阳：0 阳、1 阴

    # ---- 年系：红鸾天喜、华盖咸池、孤辰寡宿、蜚廉、破碎、龙池凤阁、天才天寿、
    #      天哭天虚、天官天福、天厨、天德月德、天空、旬空、截路空亡、年解、天使天伤 ----
    hongluan = fix(fi("卯") - raw_yb, 12)         # 卯上起子逆数年支
    out["红鸾"] = hongluan
    out["天喜"] = fix(hongluan + 6, 12)            # 红鸾对宫

    huagai_xianchi = {
        "寅": (fi("戌"), fi("卯")), "午": (fi("戌"), fi("卯")), "戌": (fi("戌"), fi("卯")),
        "申": (fi("辰"), fi("酉")), "子": (fi("辰"), fi("酉")), "辰": (fi("辰"), fi("酉")),
        "巳": (fi("丑"), fi("午")), "酉": (fi("丑"), fi("午")), "丑": (fi("丑"), fi("午")),
        "亥": (fi("未"), fi("子")), "卯": (fi("未"), fi("子")), "未": (fi("未"), fi("子")),
    }
    out["华盖"], out["咸池"] = huagai_xianchi[year_branch]

    gugu = {
        "寅": (fi("巳"), fi("丑")), "卯": (fi("巳"), fi("丑")), "辰": (fi("巳"), fi("丑")),
        "巳": (fi("申"), fi("辰")), "午": (fi("申"), fi("辰")), "未": (fi("申"), fi("辰")),
        "申": (fi("亥"), fi("未")), "酉": (fi("亥"), fi("未")), "戌": (fi("亥"), fi("未")),
        "亥": (fi("寅"), fi("戌")), "子": (fi("寅"), fi("戌")), "丑": (fi("寅"), fi("戌")),
    }
    out["孤辰"], out["寡宿"] = gugu[year_branch]

    out["蜚廉"] = fi(["申", "酉", "戌", "巳", "午", "未", "寅", "卯", "辰", "亥", "子", "丑"][raw_yb])
    out["破碎"] = fi(["巳", "丑", "酉"][raw_yb % 3])
    out["龙池"] = fix(fi("辰") + raw_yb, 12)       # 辰起子顺数年支
    out["凤阁"] = fix(fi("戌") - raw_yb, 12)       # 戌起子逆数年支
    out["天才"] = fix(soul + raw_yb, 12)           # 命宫起子顺数年支
    out["天寿"] = fix(body + raw_yb, 12)           # 身宫起子顺数年支
    out["天哭"] = fix(fi("午") - raw_yb, 12)       # 午起子逆数年支
    out["天虚"] = fix(fi("午") + raw_yb, 12)       # 午起子顺数年支
    out["天官"] = fi(["未", "辰", "巳", "寅", "卯", "酉", "亥", "酉", "戌", "午"][stem_idx])
    out["天福"] = fi(["酉", "申", "子", "亥", "卯", "寅", "午", "巳", "午", "巳"][stem_idx])
    out["天厨"] = fi(["巳", "午", "子", "巳", "午", "申", "寅", "午", "酉", "亥"][stem_idx])
    out["天德"] = fix(fi("酉") + raw_yb, 12)
    out["月德"] = fix(fi("巳") + raw_yb, 12)
    out["天空"] = fix(fi(year_branch) + 1, 12)     # 年支顺数前一位

    # 旬空：年支起，按天干距癸的步数顺数，再按阴阳校正
    xunkong = fix(fi(year_branch) + STEMS.index("癸") - stem_idx + 1, 12)
    if yinyang != xunkong % 2:
        xunkong = fix(xunkong + 1, 12)
    out["旬空"] = xunkong
    # 通行版有截路、空亡两颗；中州派则换成截空、劫煞、大耗、龙德。
    out["截路"] = fi(["申", "午", "辰", "寅", "子"][stem_idx % 5])
    out["空亡"] = fi(["酉", "未", "巳", "卯", "丑"][stem_idx % 5])
    out["年解"] = fi(["戌", "酉", "申", "未", "午", "巳", "辰", "卯", "寅", "丑", "子", "亥"][raw_yb])
    out["天伤"] = fix(5 + soul, 12)                # 交友宫（索引 5）起顺数到命宫
    out["天使"] = fix(7 + soul, 12)                # 疾厄宫（索引 7）起顺数到命宫

    # ---- 月系：解神、天姚、天刑、阴煞、天月、天巫 ----
    m = lunar_month - 1                            # 月序号（正月=0）
    out["解神"] = fi(["申", "戌", "子", "寅", "辰", "午"][m // 2])
    out["天姚"] = fix(fi("丑") + m, 12)
    out["天刑"] = fix(fi("酉") + m, 12)
    out["阴煞"] = fi(["寅", "子", "戌", "申", "午", "辰"][m % 6])
    out["天月"] = fi(["戌", "巳", "辰", "寅", "未", "卯", "亥", "未", "寅", "午", "戌", "寅"][m])
    out["天巫"] = fi(["巳", "申", "寅", "亥"][m % 4])

    # ---- 日系：三台、八座、恩光、天贵（都从月序/时序的起点顺数到生日）----
    day_index = lunar_day - 1                      # 初一=0；晚子时归次日时此值不变
    zuo = fix(fi("辰") + m, 12)
    you = fix(fi("戌") - m, 12)
    chang = fix(fi("戌") - hour_index, 12)
    qu = fix(fi("辰") + hour_index, 12)
    out["三台"] = fix(zuo + day_index, 12)
    out["八座"] = fix(you - day_index, 12)
    out["恩光"] = fix(chang + day_index - 1, 12)   # 顺数到生日再退一步
    out["天贵"] = fix(qu + day_index - 1, 12)

    # ---- 时系：台辅、封诰 ----
    out["台辅"] = fix(fi("午") + hour_index, 12)
    out["封诰"] = fix(fi("寅") + hour_index, 12)
    return out


def mutagen(year_stem):
    """生年四化：返回 {星名: 禄|权|科|忌}。"""
    return {star: grade for star, grade in
            zip(MUTAGEN[year_stem], MUTAGEN_GRADES)}


def decadals(soul, year_branch, gender, element):
    """大限：返回 {宫序号: [起岁, 止岁]}。阳男阴女顺行，阴男阳女逆行，命宫起于局数。"""
    yang = BRANCHES.index(year_branch) % 2 == 0
    forward = (gender == "male") == yang
    start_age = ELEMENT_VALUE[element]
    out = {}
    for i in range(12):
        idx = fix(soul + i if forward else soul - i, 12)
        out[idx] = [start_age + 10 * i, start_age + 10 * i + 9]
    return out


def chart(lunar_month, lunar_day, year_stem, year_branch, hour_branch,
          gender="male", fix_leap=False, is_leap=False):
    """输入农历月/日、生年干支、时支、性别，输出命身宫与星曜落宫（宫序号寅=0）。"""
    # 月序号：正月建寅，正月=0；闰月修正在日>15时把月份往后挪一格。
    month_index = fix(lunar_month + 1 - 2 + (1 if (is_leap and fix_leap and lunar_day > 15) else 0), 12)
    hour_index = BRANCHES.index(hour_branch)

    soul = fix(month_index - hour_index, 12)   # 命宫：月顺数、时逆数
    body = fix(month_index + hour_index, 12)   # 身宫：月顺数、时顺数

    soul_stem = STEMS[fix(STEMS.index(tiger_rule(year_stem)) + soul, 10)]
    soul_branch = BRANCHES[fix(soul + 2, 12)]
    element = five_elements(soul_stem, soul_branch)

    ziwei = ziwei_index(lunar_day, element)
    tianfu = fix(12 - ziwei, 12)

    palaces = [[] for _ in range(12)]
    for name, step in ZIWEI_GROUP:
        if name:
            palaces[fix(ziwei - step, 12)].append(name)
    for name, step in TIANFU_GROUP:
        if name:
            palaces[fix(tianfu + step, 12)].append(name)

    minor = minor_stars(year_stem, year_branch, month_index, hour_index)
    adjective = adjective_stars(lunar_month, lunar_day, year_stem, year_branch,
                                hour_index, soul, body)

    return {
        "soul": soul, "body": body, "soul_gz": soul_stem + soul_branch,
        "element": element, "ziwei": ziwei, "tianfu": tianfu,
        "palaces": palaces, "minor": minor, "adjective": adjective,
        "mutagen": mutagen(year_stem),
        "decadals": decadals(soul, year_branch, gender, element),
    }


def demo():
    """把 2011-06-24 辰时男那张盘的推导过程逐步打印出来。"""
    lunar_month, lunar_day, year_stem, year_branch, hour_branch = 5, 23, "辛", "卯", "辰"
    print("输入：农历五月廿三、辛卯年、辰时（对应公历 2011-06-24 07:45 男）")
    month_index = lunar_month - 1
    hour_index = BRANCHES.index(hour_branch)
    print(f"月序号={month_index}（正月建寅，正月=0），时支索引={hour_index}")
    soul = fix(month_index - hour_index, 12)
    body = fix(month_index + hour_index, 12)
    print(f"命宫=规整12({month_index}-{hour_index})={soul}（{BRANCHES[fix(soul+2,12)]}）"
          f"  身宫=规整12({month_index}+{hour_index})={body}（{BRANCHES[fix(body+2,12)]}）")
    soul_stem = STEMS[fix(STEMS.index(tiger_rule(year_stem)) + soul, 10)]
    soul_branch = BRANCHES[fix(soul + 2, 12)]
    print(f"五虎遁：辛年寅宫起{tiger_rule(year_stem)}，命宫干={soul_stem}，命宫={soul_stem}{soul_branch}")
    element = five_elements(soul_stem, soul_branch)
    print(f"五行局：{soul_stem}取{STEMS.index(soul_stem)//2+1}、{soul_branch}取"
          f"{fix(BRANCHES.index(soul_branch),6)//2+1} → {element}")
    ziwei = ziwei_index(lunar_day, element)
    print(f"起紫微：日{lunar_day}除局值{ELEMENT_VALUE[element]} → 紫微={ziwei}"
          f"（{BRANCHES[fix(ziwei+2,12)]}），天府={fix(12-ziwei,12)}")
    c = chart(lunar_month, lunar_day, year_stem, year_branch, hour_branch)
    print("十四主星落宫（宫序号: 地支 星）:")
    for i, stars in enumerate(c["palaces"]):
        if stars:
            print(f"  {i:2d} {BRANCHES[fix(i+2,12)]}: {' '.join(stars)}")
    print("十四辅星落宫:")
    for star in sorted(c["minor"], key=lambda s: c["minor"][s]):
        print(f"  {star}: {c['minor'][star]}（{BRANCHES[fix(c['minor'][star]+2,12)]}）")
    print("三十八杂曜落宫:")
    for star in sorted(c["adjective"], key=lambda s: c["adjective"][s]):
        print(f"  {star}: {c['adjective'][star]}（{BRANCHES[fix(c['adjective'][star]+2,12)]}）")
    print("生年四化:", c["mutagen"])
    print("大限（命宫起）:", c["decadals"].get(c["soul"]))


def selftest():
    """四张校准盘，逐字段比对预期值（来自 iztro 2.6.5 实测）。"""
    cases = [
        # 公历 2011-06-24 07:45 男：辛卯年、农历五月廿三、辰时
        dict(lm=5, ld=23, ys="辛", yb="卯", hb="辰", gd="male",
             soul=0, body=8, gz="庚寅", elem="木三局", zw=6, tf=6,
             stars={"紫微": 6, "天机": 5, "太阳": 3, "武曲": 2, "天同": 1, "廉贞": 10,
                    "天府": 6, "太阴": 7, "贪狼": 8, "巨门": 9, "天相": 10, "天梁": 11,
                    "七杀": 0, "破军": 4},
             minor={"天钺": 0, "铃星": 0, "地劫": 1, "天马": 3, "右弼": 4, "文昌": 4,
                    "天魁": 4, "地空": 5, "左辅": 6, "文曲": 6, "陀罗": 6, "禄存": 7,
                    "擎羊": 8, "火星": 11},
             adjective={"恩光": 1, "天哭": 1, "天空": 2, "截路": 2, "天姚": 3, "天贵": 3,
                        "天才": 3, "天巫": 3, "天福": 3, "空亡": 3, "孤辰": 3, "蜚廉": 3,
                        "破碎": 3, "天喜": 4, "三台": 4, "封诰": 4, "天厨": 4, "阴煞": 4,
                        "龙池": 5, "凤阁": 5, "华盖": 5, "天月": 5, "旬空": 5, "天伤": 5,
                        "年解": 5, "八座": 6, "月德": 6, "天官": 7, "天虚": 7, "天使": 7,
                        "台辅": 8, "红鸾": 10, "咸池": 10, "解神": 10, "天德": 10,
                        "天寿": 11, "寡宿": 11, "天刑": 11},
             mutagen={"巨门": "禄", "太阳": "权", "文曲": "科", "文昌": "忌"},
             decadal0=[3, 12], decadal1_idx=11, decadal1=[13, 22]),
        # 公历 2000-01-01 晚子时：归次日得农历十一月廿六，时支按子时；年干支仍己卯
        # 子时生，命身同位（时支索引 0，命宫=身宫=10），iztro 实测命宫干支丙子
        dict(lm=11, ld=26, ys="己", yb="卯", hb="子", gd="female",
             soul=10, body=10, gz="丙子", elem="水二局", zw=0, tf=0,
             stars={"紫微": 0, "天府": 0, "太阴": 1, "贪狼": 2, "巨门": 3, "廉贞": 4,
                    "天相": 4, "天梁": 5, "七杀": 6, "天同": 7, "武曲": 8, "太阳": 9,
                    "破军": 10, "天机": 11},
             minor=None,
             adjective={"封诰": 0, "天巫": 0, "天福": 0, "三台": 1, "天才": 1, "天寿": 1,
                        "天哭": 1, "天贵": 2, "天空": 2, "孤辰": 3, "蜚廉": 3, "破碎": 3,
                        "天伤": 3, "天喜": 4, "解神": 4, "台辅": 4, "阴煞": 4, "龙池": 5,
                        "凤阁": 5, "华盖": 5, "天刑": 5, "天使": 5, "年解": 5, "天厨": 6,
                        "月德": 6, "截路": 6, "天官": 7, "旬空": 7, "空亡": 7, "天虚": 7,
                        "恩光": 8, "天月": 8, "天姚": 9, "八座": 9, "红鸾": 10, "咸池": 10,
                        "天德": 10, "寡宿": 11},
             mutagen=None, decadal0=None, decadal1_idx=None, decadal1=None),
        # 公历 1990-08-15 午时男：庚午年、农历六月廿五
        dict(lm=6, ld=25, ys="庚", yb="午", hb="午", gd="male",
             soul=11, body=11, gz="己丑", elem="火六局", zw=11, tf=1,
             stars={"天府": 1, "太阴": 2, "廉贞": 3, "贪狼": 3, "巨门": 4, "天相": 5,
                    "天同": 6, "天梁": 6, "武曲": 7, "七杀": 7, "太阳": 8, "天机": 10,
                    "紫微": 11, "破军": 11},
             minor={"文昌": 2, "右弼": 3, "地空": 3, "地劫": 3, "天钺": 5, "火星": 5,
                    "陀罗": 5, "禄存": 6, "天马": 6, "左辅": 7, "铃星": 7, "擎羊": 7,
                    "文曲": 8, "天魁": 11},
             adjective={"天厨": 0, "蜚廉": 0, "天刑": 0, "天喜": 1, "咸池": 1, "恩光": 1,
                        "天月": 1, "天德": 1, "凤阁": 2, "寡宿": 2, "阴煞": 2, "年解": 2,
                        "八座": 3, "破碎": 3, "天姚": 4, "天福": 4, "截路": 4, "天伤": 4,
                        "天才": 5, "天寿": 5, "天空": 5, "空亡": 5, "封诰": 6, "天巫": 6,
                        "孤辰": 6, "天使": 6, "红鸾": 7, "三台": 7, "天贵": 7, "龙池": 8,
                        "华盖": 8, "旬空": 8, "天官": 9, "月德": 9, "解神": 10, "台辅": 10,
                        "天哭": 10, "天虚": 10},
             mutagen={"太阳": "禄", "武曲": "权", "太阴": "科", "天同": "忌"},
             decadal0=[6, 15], decadal1_idx=0, decadal1=[16, 25]),
        # 公历 2024-02-10 子时男：甲辰年、农历正月初一
        dict(lm=1, ld=1, ys="甲", yb="辰", hb="子", gd="male",
             soul=0, body=0, gz="丙寅", elem="火六局", zw=7, tf=5,
             stars={"天同": 2, "武曲": 3, "破军": 3, "太阳": 4, "天府": 5, "天机": 6,
                    "太阴": 6, "紫微": 7, "贪狼": 7, "巨门": 8, "天相": 9, "天梁": 10,
                    "廉贞": 11, "七杀": 11},
             minor={"禄存": 0, "天马": 0, "火星": 0, "擎羊": 1, "左辅": 2, "文曲": 2,
                    "天钺": 5, "右弼": 8, "文昌": 8, "铃星": 8, "地空": 9, "地劫": 9,
                    "天魁": 11, "陀罗": 11},
             adjective={"封诰": 0, "旬空": 0, "阴煞": 0, "天哭": 0, "天贵": 1, "三台": 2,
                        "华盖": 2, "天喜": 3, "天巫": 3, "天厨": 3, "天空": 3, "孤辰": 3,
                        "凤阁": 4, "天才": 4, "天寿": 4, "台辅": 4, "蜚廉": 4, "年解": 4,
                        "天官": 5, "天伤": 5, "解神": 6, "龙池": 6, "截路": 6, "咸池": 7,
                        "恩光": 7, "天福": 7, "月德": 7, "空亡": 7, "天刑": 7, "天使": 7,
                        "八座": 8, "天月": 8, "天虚": 8, "红鸾": 9, "天姚": 11, "天德": 11,
                        "寡宿": 11, "破碎": 11},
             mutagen={"廉贞": "禄", "破军": "权", "武曲": "科", "太阳": "忌"},
             decadal0=[6, 15], decadal1_idx=1, decadal1=[16, 25]),
    ]
    ok = 0
    for idx, t in enumerate(cases, 1):
        c = chart(t["lm"], t["ld"], t["ys"], t["yb"], t["hb"], t["gd"])
        actual = {}
        for i, names in enumerate(c["palaces"]):
            for n in names:
                actual[n] = i
        checks = [
            ("命宫", c["soul"], t["soul"]), ("身宫", c["body"], t["body"]),
            ("命宫干支", c["soul_gz"], t["gz"]),
            ("五行局", c["element"], t["elem"]),
            ("紫微", c["ziwei"], t["zw"]), ("天府", c["tianfu"], t["tf"]),
            ("落宫星集合", sorted(actual), sorted(t["stars"])),
        ] + [(f"星-{n}", actual.get(n), pos) for n, pos in t["stars"].items()]
        if t["minor"]:
            checks += [("辅星集合", sorted(c["minor"]), sorted(t["minor"]))]
            checks += [(f"辅-{n}", c["minor"].get(n), pos)
                       for n, pos in t["minor"].items()]
        if t["adjective"]:
            checks += [("杂曜集合", sorted(c["adjective"]), sorted(t["adjective"]))]
            checks += [(f"杂-{n}", c["adjective"].get(n), pos)
                       for n, pos in t["adjective"].items()]
        if t["mutagen"]:
            checks += [("生年四化", c["mutagen"], t["mutagen"])]
        if t["decadal0"]:
            checks += [
                ("命宫大限", c["decadals"].get(c["soul"]), t["decadal0"]),
                ("第二宫大限", c["decadals"].get(t["decadal1_idx"]), t["decadal1"]),
            ]
        bad = [(k, a, e) for k, a, e in checks if a != e]
        if bad:
            print(f"盘 {idx} 失败：")
            for k, a, e in bad:
                print(f"  {k}: 期望 {e}，实得 {a}")
        else:
            print(f"盘 {idx} 通过（{len(checks)} 项）")
            ok += 1
    print(f"\n{ok}/{len(cases)} 张盘通过")
    return ok == len(cases)


if __name__ == "__main__":
    if "--demo" in sys.argv:
        demo()
    else:
        sys.exit(0 if selftest() else 1)
