# docs/wenmo/ —— 文墨天机排盘规格、算法细节与复刻验证

本目录收拢文墨天机（移动版 2.5.26 + PC 2.0.15）逆向分析与 TypeScript 复刻沉淀出的核心技术规格、安星细节、历法口径与预言机实盘对拍文档。2026-12-03 重组自原 `docs/apk-reverse/`：13 份过程性文档（动态环境排查 / 模拟器方案 / 通用 playbook / native triage / 路径自检脚本等）已退役删除，保留文档正文中对它们的引用按历史叙述理解，退役事实以各文内「已随 2026-12-03 清理退役」注记为准。

> 架构决策：现有 `iztro` 内核保持不变，文墨复刻引擎（`scripts/wenmo-pan/`）作为独立可选内核并存。本仓三合派禁用口径（宫干自化、来因宫）见 [AGENTS.md](../../AGENTS.md)「体系口径」。

## 文档导航（22 份）

### 一、总览与定论

| 文件 | 内容 |
| --- | --- |
| [conclusions.md](conclusions.md) | 15 条已定论结论真相源（体系编号、神煞星名、长生档位、晚子时/闰月/来因宫、`.mlk` 密钥、预言机路线与口径差异） |
| [ts-reimplementation-gap.md](ts-reimplementation-gap.md) | 从「看懂」到「TS 完整复现」的目标差距、双内核架构与六档复现台账 |

### 二、语言无关规格与复刻实盘验证

| 文件 | 内容 |
| --- | --- |
| [algorithm-spec.md](algorithm-spec.md) | 紫微斗数排盘算法语言无关规格（流水线、口诀、取数与索引表） |
| [pattern-spec.md](pattern-spec.md) | 格局判定语言无关规格 |
| [pattern-audit-2026-11-27.md](pattern-audit-2026-11-27.md) | APK 格局条文 vs `scripts/patterns/` 交叉校对报告 |
| [ziwei_core_reference.py](ziwei_core_reference.py) | `algorithm-spec.md` 配套可运行 Python 最小安星参考实现（零外部依赖） |
| [pc-engine-reimplementation.md](pc-engine-reimplementation.md) | PC 2.0.15 源码复刻 `scripts/wenmo-pan/`、静态表三方对拍与 216 例内核口径对照 |
| [oracle-validation-1000-2026-12-02.md](oracle-validation-1000-2026-12-02.md) | AIR 51.5.1 原版预言机闭环、1,000 例与全库 674,976 例 1:1 实盘对拍记录（含子时地劫原版 bug 发现） |

### 三、安星规则与配置细节

| 文件 | 内容 |
| --- | --- |
| [report.md](report.md) | WMTJ 排盘逻辑全流程主报告（定论以 `conclusions.md` 为准） |
| [as3-config-binding.md](as3-config-binding.md) | AS3 配置档位到变体表的明文绑定（长生十二神、魁钺四法、驿马与 `§N§` 字符串池） |
| [feixing-chain.md](feixing-chain.md) | `2723K==2`（三合盘）分支链逐方法还原与体系编号纠错 |
| [shensha-methods.md](shensha-methods.md) | 神煞族 26 个落宫方法逐条规则与星名纠错 |
| [late-zi-four-modes.md](late-zi-four-modes.md) | 晚子时四档：两正交开关 `3317K` × `3385K` 与 `5266K` 换日逻辑 |
| [leap-month-three-modes.md](leap-month-three-modes.md) | 闰月三法：设置开关直传与 `2348K` 月份归属改写链路 |
| [laiyin-selfmutagen.md](laiyin-selfmutagen.md) | 来因宫显示侧标记与宫干自化内嵌落星 API 细节（本仓按纪律禁用） |

### 四、历法内核、内嵌数据与格式规范

| 文件 | 内容 |
| --- | --- |
| [js-calendar-engine.md](js-calendar-engine.md) | 内嵌 205KB JS 历法引擎分析（儒略日、真太阳时、四柱与无中气置闰） |
| [js-engine-deep-dive.md](js-engine-deep-dive.md) | JS 历法引擎四项深挖（`yueLiCalc`、`SSQ.calcY`、回历 `oba`、闰月三法边界） |
| [calibration-precision.md](calibration-precision.md) | 朔望/节气校准表分段精度核验及与 `lunar-typescript` 同源证明 |
| [jwstr-embedded-data.md](jwstr-embedded-data.md) | JWSTR 内嵌资源解包（城市 4 字符坐标编码、时区表、UI HTML 与格局库） |
| [data-residual.md](data-residual.md) | 夏令时规则编码破译、XLSX 三表逐格展开与 3,192 城市表复核 |
| [data-completion-2026-11-29.md](data-completion-2026-11-29.md) | 7 颗留白星与四化/魁钺/长生三张变体表落仓 `scripts/data/` 记录 |
| [oracle-injection-and-mlk.md](oracle-injection-and-mlk.md) | SWF P-code 注入工作流、ZWS 容器与移动/PC 共用 `.mlk` 格式及密钥规范 |
