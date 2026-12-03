# 从 PC 明文源码到 TS 排盘引擎——本轮复刻与对拍记录

> 本文记录 2026-12-01 将文墨天机 PC 2.0.15 反编译源码复刻为 TypeScript 排盘库（`scripts/wenmo-pan/`）的产出、216 例内核逐字段对拍结果、已知口径差异，以及 2026-12-02 补齐的 1,000 例真机原版引擎 1:1 对拍结论（完整记录见 [oracle-validation-1000-2026-12-02.md](oracle-validation-1000-2026-12-02.md)）。
>
> 证据标注沿用本目录惯例：`observed`＝代码/对拍脚本直接读到；`inferred`＝据代码推断、未运行时验证；`unknown`＝确实查不到。
> 动态预言机排查、SWF 字节码注入与 `.mlk` 格式破译见 [oracle-injection-and-mlk.md](oracle-injection-and-mlk.md)；静态逆向总报告见 [report.md](report.md)；复现目标与差距见 [ts-reimplementation-gap.md](ts-reimplementation-gap.md)。

---

## 一、背景与思路调整

用户最初希望先建一台文墨天机「预言机」：从 674,976 条基准语料中选 16 个生辰，用文墨本体导出结构化命盘文本，再与自研 TypeScript 排盘库逐字段对照。

动态采集在多条路径上先后受阻（完整取证见 [oracle-injection-and-mlk.md](oracle-injection-and-mlk.md)）：

1. **Wine 跑 PC 版失败**：安装器与运行时虽能落盘，但实测 `文墨天机.exe` 对 `App.swf` 打开后 `NtReadFile` 计数恒为 0，且存在 Wine AIR COM marshalling 报错，业务 SWF 未能真正运行（observed）。
2. **Android 模拟器重签名 APK 被拦截**：P-code 字节码注入已打通，但 Harman AIR 33 在 `libCore.so` 与 `classes2.dex` 双层做包完整性校验，重签名后进程启动即退出（observed）。
3. **模拟器原版 `.mlk` 导入受 Android 13/14 SAF 阻塞**：此前曾误判为「手机版使用另一把 DES 密钥」；后续直接拉取原版 App 自导出的真机样本解密，已证实 PC 与手机版**共用同一把密钥 `56965747`** 及同一套嵌套格式，导入报错实为 App 自身对 Android 13/14 `content://` 文件读取不兼容（连自导出文件回导也失败，observed）。用户同时明确不走 UI 自动化路线。
4. **AIR SDK `adl.exe` 双注入方案已就绪**：无需签名校验、已完成 `ZWMobilePro` 构造函数与 `WenMoTianJiK4896K` 轮询状态机双注入，当前仅等待用户手动下载 Windows 版 AIR SDK 33.1.x zip。

在等待真机预言机打通的同时，我们手里已有 PC 2.0.15 全明文反编译源码（618 个 `.as` 文件，核心排盘引擎 `WenMoTianJiK...353419K.as` 5,835 行 + 数据表 `GlobalConsts.as`）。因此先直接按明文源码把完整排盘引擎复刻为 TypeScript，并与本仓现行内核做逐字段对拍。

---

## 二、本轮产出

两项仓库内新产物（目前均未接进 CLI 生产链路）：

| 产物 | 内容 | 规模 |
| --- | --- | --- |
| `scripts/data/wenmo-pc-tables.json` | 从 PC `GlobalConsts.as` 提取的 68 张原始表（亮度四表、四化基表与 16 张变体表、禄存、天马、魁钺四套、火铃、截空三套、流昌流曲、十二神、杂曜查表等） | 30,861 字节 |
| `scripts/wenmo-pan/` | 4 个 TS 模块，按 PC 2.0.15 源码逐公式复刻的完整排盘与六层运限内核 | 2,169 行（`wenmo-engine.ts` 1046 / `wenmo-paipan.ts` 614 / `wenmo-tables.ts` 504 / `index.ts` 5） |

核心能力与公开入口（`scripts/wenmo-pan/index.ts` 统一导出）：

- **`paipan(input)`**：公历生辰（支持经度真太阳时校正、晚子时 `nextDay`/`sameDay`、闰月 `current`/`next`/`mid15`）→ 完整命盘，包含命宫、身宫、五虎遁宫干、五行局、紫微/天府及 14 主星、命主、身主、子年斗君、14 辅煞、42 颗杂曜（含正副截空/旬空，每盘共 70 颗原局星）、四组十二神（长生/博士/岁前/将前）、生年四化与命宫宫干四化、大限（按五行局起运）与小限虚岁序列。
- **`paipanFortune(chart, target)`**：任意目标公历时刻的**六层运限快照**——大限（含 1 至局数−1 岁童限：一命二财三疾四夫五福）、小限、流年、流月、流日、流时，每层均含旋转宫名、四化与 12 流曜（昌曲魁钺羊陀禄鸾喜马火铃），另附流年岁前/将前/博士十二神。
- **`renderChart(chart, fortune?)`**：输出结构化文本（调试与对照用）。
- **`WenmoConfig` 流派开关**：覆盖亮度四流派（QS / ZZ / XD1 / XD2，直接复用 `scripts/data/wenmo-tables.ts` 的 `SB_BY_SCHOOL`）、六干（甲/戊/庚/辛/壬/癸）四化变体、魁钺四套、截空旬空三口径、天空两口径、天伤天使两口径、长生顺逆与土五局起宫、命主两口径、年/月天马、流年四化取干、闰月与晚子时口径。

复刻过程中对照 PC 源码纠正了早期原型的两类问题（observed）：一是大限起运虚岁改为按五行局数（2–6 岁）起并补出童限；二是修正了多张杂曜表的映射（`_AX_HL_ARR` 实为火铃而非龙池凤阁、`_AX_TY_ARR` 为天月而非天哭、`_AX_JS_ARR` 为解神而非天虚、ID 80 为华盖+1 的劫煞）。

**接线状态**（observed）：`scripts/wenmo-pan/` 目前为独立模块，未被 CLI 命令或 `scripts/algorithm.ts` 引用，尚未做「双内核可切换」接线。

---

## 三、验证结果与边界

所有验证分四层，口径分开列报，避免混算：

### 3.1 静态数据表三方对拍（12 项全绿，observed）

| 对拍项 | 口径 | 结果 |
| --- | --- | --- |
| 亮度 QS / XD1 / ZZ / XD2 四表 | PC `wenmo-pc-tables.json` ↔ 本仓 `SB_BY_SCHOOL`（83×13 逐格） | 4/4 一致 |
| 星名 83 项 | PC `stars_CHS_clean` ↔ `WENMO_STARS` | 83/83 一致 |
| 四化 10 干 | PC `_AX_SHB_ARR` ↔ `SIHUA_BASE` | 10/10 一致 |
| 禄存 10 干 / 天马 12 支 | PC 1-based ↔ 复刻 0-based（`PC[i] = TS[i-1] + 1`） | 一致 |
| 魁钺四法 | PC 1-based ↔ 复刻 0-based | 4/4 一致 |

说明：星名在 PC 2.0.15 与本仓 `WENMO_STAR_ID_TO_NAME`（66 项）之间有 21 处差异——5 处为版本间 ID 演化（46 月德↔大耗、50 封诰↔解神、62 大耗↔月德、78 旬空↔副旬、80 劫煞↔阴煞，与 `report.md` 第八章吻合），16 处为本仓表未收录的杂曜/博士神 ID（49/54/56/61/63/66–76）。

### 3.2 整盘逐字段对拍：216 例对照本仓内核（observed）

使用 `scripts/wenmo-pan/` 与本仓现行排盘内核 `scripts/algorithm.ts`（`iztro 2.6.5` + 文墨 XD2 亮度覆写）跑了 **216 例**逐字段对拍：

- **16 例**：来自 `~/wmtj-work/benchmark-samples.json`（覆盖 12 时辰、4 闰月、5 个年代）
- **200 例**：1950–2026 均匀生成的合成生辰样本（覆盖 12 月、12 时辰、男女与闰月）

结果：

- **核心字段 216/216 全部一致**：命宫、身宫、五行局、紫微落宫、命主、身主、十二宫天干、十二宫宫名、14 主星落宫与亮度及生年四化、大限起止虚岁、小限起始虚岁。
- **确认的 4 处已知口径差异（均按 PC 2.0.15 源码为准）**：
  1. **辛年天魁/天钺**：文墨默认 `kuiYue=1` 为寅/午，iztro 为午/寅（对应文墨 `kuiYue=4`，已验证切换后一致）。
  2. **截空/旬空命名**：文墨输出正副截空与正副旬空，iztro 命名为截路与空亡。
  3. **闰月十五后子年斗君**：PC 源码 L3878 与命宫共用折算后的农历月，iztro 仍取原始农历月（16 例中命中 3 例闰月十五后、200 例中命中 4 例）。
  4. **月德（ID 46）与大耗（ID 62）亮度归属**：PC 2.0.15 以 ID 62 为大耗（有亮度）、ID 46 为月德（无亮度），本仓旧 2.5.8 映射表两项互换。

### 3.3 边界断言与仓库闸门（observed）

- **5 组边界断言全过**：晚子时 `nextDay` 与次日早子时等价且区别于 `sameDay`；真太阳时跨午夜日期回退（喀什 75.99°E 00:30 回退前日亥时）；童限 1–2 岁落宫；庚干四化变体（`siHuaGeng: 1` 太阴科 vs `3` 天府科）；辛年魁钺变体（`kuiYue: 1` 寅 vs `4` 午）。
- **全仓闸门全绿**：
  - `npm run typecheck`：0 错误
  - `npx eslint scripts/wenmo-pan/`：0 错误 0 警告
  - `npm run code-style:ratio`：0 回归（4 个新文件均 ≤ 31%）
  - `node scripts/purple-star.ts selftest`：169/169 通过
  - `npm test`：1130/1130 通过（全 8 层）

### 3.4 验证边界与 2026-12-02 真机对拍更新

- 上述 `selftest`（169 项）与 `npm test`（1130 项）测的是仓库**原有内核与 CLI**，只证明新目录未破坏既有功能，尚未把 `scripts/wenmo-pan/` 纳入回归套件。
- **2026-12-02 真机原版引擎 1:1 实盘对拍已闭环**：借 AIR 51.5.1 SDK `adl64.exe` + `OracleHarness.as` 反射加载原版 `ZWDesktop.swf`，已完成 **1,000 例（70,000 颗星落宫）** 逐字段实盘对拍（含 16 例 `benchmark-samples.json` 原版 AI 文本），排除文墨自身子时地劫查 `SB[28][0]=0` 的越界 bug（154 例）后 **1,000/1,000 全字段一致**。运行环境已收进 `.wenmo-oracle/` 与 `tools/wenmo-oracle/`，详述见 [oracle-validation-1000-2026-12-02.md](oracle-validation-1000-2026-12-02.md)。

---

## 四、剩余待办

1. **~~真机 16 例实盘对拍~~（已超额完成，2026-12-02）**：已扩展至 1,000 例全字段 1:1 对拍通过（`npx tsx tools/wenmo-oracle/verify-oracle.ts`）。
2. **六层运限与历法端到端对拍（可选）**：当前 1,000 例已覆盖原局全部 70 星、四组十二神与大限/小限；后续可补流年/流月/流日/流时与 `StageWebView` 历法桥对拍。
3. **双内核接线**：按 `ts-reimplementation-gap.md` 的架构决策，保持 `scripts/algorithm.ts`（iztro）不动，为上层提供可选内核适配器并补入独立测试层。
