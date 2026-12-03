# 逆向结论真相源（定论清单）

> 面向对象：要引用某条逆向结论的人（写文档、写 TS 复现代码、回答口径问题）。
> 本文只收**已经定论**的条目。每条给出「现在的说法」「被推翻的旧说法」「证据在哪」。凡是本文未收的，仍按来源文档各自表述，不在这里替它拍板。
> 与 `report.md` 的关系：报告保留当时的推理与历史证据，但其中若干段落是纠错补丁叠出来的，不宜再当定论入口。定论以本文为准，细节回来源文档看。

## 怎么用

遇到一条结论先查本文：

- **本文有** → 用本文的定论，旧说法只在说明「为什么以前写错了」时引用。
- **本文没有** → 回到来源文档，按它标的 observed / inferred / unknown 保留边界，不要把 inferred 当 observed 用。
- **要改定论** → 改本文对应行，并在证据文档里同步；不要只改报告，否则补丁又叠一层。

## 定论清单

| # | 主题 | 现在的定论 | 被推翻的旧说法 | 证据 |
|---|---|---|---|---|
| 1 | 体系编号 | `2723K == 1/2/3` = 飞星 / 三合 / 四化；`2723K==2` 是**三合盘** | 报告原文写作「三合/飞星/四化」，顺序写反 | `feixing-chain.md` 第 0 章（三处独立硬证据）；`report.md` 3.1 节纠错块 |
| 2 | 神煞星名 | `2429K`=年解(79)、`2407K`=破碎(53)、`2421K`=天官(30)/天福(29)；劫煞在 `2413K`(80)、阴煞在 `2424K`(54)、天刑在 `2450K` | 报告旧标注把 2429K 写作劫煞、2407K 写作阴煞、2421K 含天刑 | `shensha-methods.md`（26 方法逐条表）；`report.md` 第 8 节对照表 |
| 3 | 长生档位 | `cfg_ax_12cs1=="2"` 不分阴阳顺排、`"1"` 才按阴阳＋性别翻；`cfg_ax_12cs2=="2"`→`_AX_SECS_ARR[6]`（起寅）、`"1"`→`[2]`（起申） | 报告 6.5「写反」：把 `"1"`/`"2"` 的分支对调 | `as3-config-binding.md` 第 2 章（P-code 跨文件解出明文 `"2"`） |
| 4 | 来因宫 / 宫干自化 | 来因宫是显示侧条件标记（本宫干 == 生年干），无独立落宫方法；宫干自化**有计算**但内嵌在落星 API（`92CK2K`/`92CD2K` 写 `2696K`/`2697K`），两者都没有独立命名的方法。本仓按纪律禁用 | 旧判「飞星来因宫独立计算未找到」「宫干自化无独立计算」 | `laiyin-selfmutagen.md`；`ts-reimplementation-gap.md` 6.1 节 1.3 |
| 5 | 动态验证状态 | **历法内核已动态验证**：Node `vm` 直跑 APK 的 205KB JS 引擎（零设备），四柱对拍、真太阳时、EoT、晚子时均实测；**安星流程整包动态调试仍未做** | 报告第九章第 1 条旧标题「动态运行验证未做」 | `report.md` 第九章（原三份动态验证过程文档已随 2026-12-03 清理退役，实测事实保留在本行） |
| 6 | 字符串池完整度 | 302096 字节明文完整，`slot_map` 10329 条覆盖零空隙；所谓「剩余 175941 字节未解密」是误读——那段正是明文的 zlib 压缩体 | 「剩余 175941 字节未解密」 | `report.md` 第九章第 4 条；`as3-config-binding.md`（`§N§` 占位符跨文件绑定） |
| 7 | 校准表年份 | 校准表分段覆盖区间的旧「公元前 1616~2404」是年份换算错误，已订正 | 旧年份范围 | `calibration-precision.md` |
| 8 | 晚子时 | 四档 = 两个正交开关 `3317K`（早子时，默认 `"2"`）× `3385K`（晚子时八字，默认 `"1"`）；换日落点 `5266K`，APK 默认「视为次日」 | 旧笔记把四档当作四个并列配置项 | `late-zi-four-modes.md`；`ts-reimplementation-gap.md` 6.1 节 1.1 |
| 9 | 闰月三法 | 三法走事件参数直传（非全局配置），1=本月 / 2=下月 / 3=月中分界（默认）；核心改写只有 `2348K` 一句：闰月且模式≠1 → 目标农历月 +1 | 旧笔记找 `pp_cfg_runyue_*` 全局配置，零命中 | `leap-month-three-modes.md`；`ts-reimplementation-gap.md` 6.1 节 1.2 |
| 10 | native 层 | `libCore.so` 是 Adobe AIR 运行时本体，全 APK 仅 5 个 ELF，DEX 是 AIR 壳，native 无紫微业务代码；排盘在 AS3 + WebView JS | 早先推测历法运算在 native 层 | `report.md` 1.1 / 2.1（native 两份专题文档已退役，结论保留在 report.md 与本行） |
| 11 | PC 与移动版 `.mlk` 密钥 | **PC 与移动版共用同一把 DES 密钥 `56965747` 与同一套嵌套格式** `lzma_alone(hex(DES-ECB(b64(count)+"\\ "+b64(lzma_alone(cases_json)))))`，LZMA 字典 `0x100000`、头部 bytes 5:13 必须写显式解压长度 | `pc-engine-reimplementation.md` 初稿曾判「手机版另一把密钥、36056 候选全负」——当时只试了 `benchmark.mlk` 的 PC 变体参数（字典 `0x800000` + 未知长度标记），未拉真机样本对照 | `oracle-injection-and-mlk.md` 第四章（真机导出样本双向解包与重打包 roundtrip） |
| 12 | 动态预言机路线定性（2026-12-01） | Wine 跑 PC 版死路（`文墨天机.exe` 打开 `App.swf` 后 `NtReadFile` 恒 0，业务从未运行）；模拟器重签名 APK 被 Harman AIR 33 双层校验自杀（`libCore.so` 0xfb2419 + `classes2.dex` 0x1aefff）；原版 App 的 `.mlk` 导入在 Android 13/14 上自身失效（自导出回导也失败）；可行通路是 AIR SDK `adl.exe`（不校验签名）跑双注入 SWF | 早先「AIR 运行时能静默装进 Wine，卡在 GLX」只是安装器现象，未触及业务加载层 | `oracle-injection-and-mlk.md` 第一/三/五章 |
| 13 | SWF 字节码注入工作流 | 绕开 FFDec AS3 源码级重编译（混淆类型解析失败），改走 P-code 层：`ffdec -decompress` 解 ZWS → `ASM3Parser.parse` + `MissingSymbolHandler` 全 true → `setCode` + `setCodeBytes(getBytes())` + `DoABC2Tag.setModified(true)`（缺 `setModified(true)` 则 `saveTo` 原样拷贝旧字节）→ 单参 `saveTo`（三参会输出 Harman 加密 `GFX` 头）。移动版 `ZWS` 之外的 `CWS` 直接 zlib 压缩即可 | 早期 `OracleInject.java`（ScriptPack 编译路线） | `oracle-injection-and-mlk.md` 第二章 |
| 14 | 移动版 2.5.26 关键方法名 | 排盘入口 `WenMoTianJiK5233K(false, sex, 0, birth, jd, 8, -1)`（7 参签名与 PC `081228E58E2E...K` 完全一致）；导出 `zwpan.WenMoTianJiK2591K(true,true):String`（对应 PC `081412CC425C...K`）；`zwpan` 工厂 `WenMoTianJiK5142K()`（纯 new 无初始化依赖）；排盘经 StageWebView JS 桥**异步**回调，同步 oracle 不可行 | 无（首次定位） | `oracle-injection-and-mlk.md` 第五章（P-code 导出交叉验证） |
| 15 | PC 2.0.15 vs 本仓内核口径差异 | 216 例（16 基准 + 200 合成）逐字段对拍：核心字段（命宫/身宫/五行局/紫微/命主/身主/宫干/宫名/14 主星亮度四化/大限/小限）全部一致；仅 4 处已知口径差（辛年魁钺、截空旬空命名、闰月十五后子年斗君、ID 46 月德与 62 大耗亮度互换），均以 PC 2.0.15 源码为准 | `pc-engine-reimplementation.md` 初稿只做了 12 项静态表对拍，未跑整盘 | `pc-engine-reimplementation.md` 第三章（216 例对拍与 5 组边界断言） |

## 仍存疑（不下定论）

以下几项来源文档明确标了 unknown / inferred，别在引用时抹掉边界：

- `1359388K` 四值的业务含义（`inferred`）：文案解为天/地/人/限流盘，但「地盘/人盘为何以身宫或第 11 宫为太极点」无术数依据，仅确认代码行为。见 `feixing-chain.md` 第 8 章。
- `XLP[3]` 前缀来源（`unknown`）：`2492K` 写 `2863K` 的前缀标签未追到表定义。见 `feixing-chain.md` 第 8 章、`ts-reimplementation-gap.md` 6.2 节 2.3。
- `1359089K` 命名（`inferred`）：任务称「起运开关」，代码证据更像性别驱动的顺逆开关。见 `feixing-chain.md` 第 8 章。
- 体系开关 `2723K` 三值、盘类型 `1359388K` 四值的运行时取样：需 arm64 模拟器 + Frida，会话隔离了 `/dev/kvm`，见 `ts-reimplementation-gap.md` 6.4 节。
- 校准表逐段天文对拍的精度上限：主干已闭合，细枝未清，见 `calibration-precision.md`。

## 本仓纪律提醒

来因宫与宫干自化在本仓是**禁用项**（见 `AGENTS.md`「体系口径」）。逆向查清它们怎么算，不等于要在 TS 复现内核里实现；是否复刻属于「有意口径分歧」的决策，不擅自改内核。
