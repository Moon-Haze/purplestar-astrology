# 路径规范：docs/apk-reverse/ 文档的路径与行号口径

> 本文是 WMTJ 逆向文档集的**路径与行号口径单一真相源**。所有 `docs/apk-reverse/*.md` 文件引用路径、标注源码行号时，以本文为准。
> 目标：消除「同一产物多种写法」「行号口径混用导致数字对不上」两类漂移。
> 标记：**observed** = 本轮实测磁盘状态；**约定** = 本文定下的书写规则。

---

## 一、三个根目录的写法约定（observed 事实 + 约定）

| 场景 | 统一写法 | 含义 |
|---|---|---|
| 工作副本产物 | `.wmtj-re/...` | 逆向中间产物，已被 `.gitignore` 忽略、**不入 git**，全部在仓库根下的 `.wmtj-re/` |
| 分析文档 | `docs/apk-reverse/report.md` | 本文所在的一组文档，仓库根相对路径 |
| 原始 APK | `apk/WMTJ-Pro64-2.5.26.apk` | 仓库根相对路径 |
| 本机 Android SDK | `/home/swix/Android/Sdk` | 绝对路径，仅环境事实类文档（路线 B 系列）保留，属**外部依赖**不是仓库产物 |
| 预言机外部工作区 | `~/wmtj-work/` | 2026-11-30 起动态预言机与 SWF 注入产物目录（`pc-src/`、`adl-app/`、`WmtOraclePatcher.java`、`zws-pack.py`、`benchmark-*.mlk` 等），位于仓库外、不入 git |

**约定**：

1. 文档内引用仓库内产物，一律用**仓库根相对路径**（`.wmtj-re/...` / `docs/apk-reverse/...` / `apk/...`），不要写 `/home/swix/Code/TypeScriptProjects/purplestar-astrology/...` 绝对路径。
2. 引用同目录文档可写裸文件名（如 `report.md`），但要确保该名字在全集里唯一；跨目录一律带相对路径。
3. Android 设备路径（`/data/local/tmp/frida-server`）和设备环境变量不是仓库路径，按原样写。

---

## 二、.wmtj-re/ 关键产物清单（observed，逐项磁盘核实）

| 产物 | 规范路径 | 说明 |
|---|---|---|
| 原始 APK 副本 | `.wmtj-re/orig.apk` | 与 `apk/WMTJ-Pro64-2.5.26.apk` 同份 |
| 解包目录 | `.wmtj-re/extracted/` | APK 全量解压（assets/App.swf、lib/、xml/ 等） |
| 备用解包 | `.wmtj-re/tmp/elfscan/` | 另一份全量解压，内容与 extracted 相同；历史文档用到，保留 |
| SWF 主程序 | `.wmtj-re/extracted/assets/App.swf` | 13MB，排盘业务真正所在 |
| 语言包 | `.wmtj-re/extracted/assets/assets/xml/lang_cn/cn.xml`（繁体 `lang_tw/tw.xml`） | 配置项 id 与文案 |
| FFDec 工具 | `.wmtj-re/tools/ffdec/` | 反编译器 |
| FFDec 反编译输出 | `.wmtj-re/out/scripts/` | 与 `as-src2/scripts/` 内容相同（实测逐字节 diff 相同） |
| JWSTR 解包产物 | `.wmtj-re/jwstr/` | `WMTJ_calendar_engine.js`、`jwstr_*_ALONE.bin`、解包脚本等 |
| 字符串池映射 | `.wmtj-re/pool-linked.json` | 5353 个 slot → 明文映射，解 `§N§` 占位符用 |
| 星曜槽位表 | `.wmtj-re/STAR-SLOT-COMPARISON.md` | 82 槽 ID → 星名对照 |
| P-code | `.wmtj-re/pcode2/scripts/` | FFDec P-code，用于解 QName（另有 `pcode/`、`pcode-out/`、`pcode-out2/` 旧副本） |
| Python 环境 | `.wmtj-re/venv/` | androguard / apkInspector 等 |
| 动态验证脚本 | `.wmtj-re/tools/` | 历法引擎 Node vm 验证脚本 |

---

## 三、AS3 源码四个副本的关系（这是行号漂移的根源，observed）

`9367K.as`（排盘主类）在四个副本里都存在，但**行号和写法不同**：

| 副本 | `9367K.as` 行数 | `2364K` 定义行 | 写法特征 |
|---|---|---|---|
| `.wmtj-re/as-deobf/scripts/` | 7146 | 1229 | FFDec 去混淆二次处理：用 `_temp_N` 变量改写掉大部分 `§§push/§§pop`（`§§push` 90 处），表达更可读 |
| `.wmtj-re/as-src2/scripts/` | 7221 | 1241 | FFDec 原始输出：保留 `§§push/§§pop`（122 处）与 `if(常量){}` 空块 |
| `.wmtj-re/out/scripts/` | 7221 | 1241 | 与 as-src2 **字节相同**（实测 diff 无差异） |
| `.wmtj-re/as-src/scripts/` | — | — | **空/残缺副本**（`9367K.as` 为 0 字节，全目录仅 73 文件），不要再引用 |

**关键结论**：

- `as-deobf` 与 `as-src2`/`out` 是**同一份源码的两种反混淆程度**，不是不同版本——方法号相同、逻辑相同，只是行号和中间变量写法不同；
- `as-src2` ≡ `out`（字节相同），`as-deobf` 是去混淆增强版；
- `as-src/` 是废副本，**所有文档不得再引用它**。

---

## 四、行号口径约定（消除同一方法号两套数字）

由于 `as-deobf`（7146 行）和 `as-src2`（7221 行）行号整体漂移，本文集此前出现过两套行号混用。约定：

1. **每份文档头部必须声明自己用哪份副本的行号**。模板：
   > 行号口径：本文统一用 `.wmtj-re/as-deobf/scripts/`（9367K.as 共 7146 行）；另一副本 as-src2 为 7221 行，同一方法号行号不同，引用前须 `grep -n` 复核。
2. **现文档口径现状**（observed）：
   - 用 **as-src2（7221 行）**：`report.md`、`as3-config-binding.md`、`jwstr-embedded-data.md`、`native-analysis.md`、`native-residual.md`、`laiyin-selfmutagen.md`、`late-zi-four-modes.md`、`leap-month-three-modes.md`；
   - 用 **as-deobf（7146 行）**：`feixing-chain.md`、`shensha-methods.md`、`js-engine-deep-dive.md`；
   - 已在文内标注差异：`feixing-chain.md`（开头 + 41 行）、`shensha-methods.md`（开头 + 192 行驿马）、`as3-config-binding.md`（开头）。
3. **锚点优先用方法号，不唯行号**。方法号（如 `2543K`）在四个副本里稳定不变；行号会漂移。引用格式建议 `方法号（副本）：行号`，例如 `2543K（as-src2）：4458`。
4. P-code 文件（`.wmtj-re/pcode2/scripts/.../XxxK.pcode`）的行号是独立坐标，标注时明确写 `XxxK.pcode:NNNN`，不要和 `.as` 行号混。

---

## 五、文档集清单与分组（目录自报为准）

| 组 | 文档 | 作用 |
|---|---|---|
| 入口 | `index.md`、`path-convention.md`（本文）、`conclusions.md` | 导航、路径口径与定论真相源 |
| 目标与台账 | `ts-reimplementation-gap.md`、仓库根 `task.md` | TS 复现的目标/差距声明与待办台账 |
| 主报告 | `report.md` | 排盘逻辑全流程主报告 |
| 规格与校对 | `algorithm-spec.md`、`pattern-spec.md`、`pattern-audit-2026-11-27.md` | 语言无关排盘/格局规格与格局交叉校对 |
| 材料 | `materials.md`、`playbook.md`、`wmtj-unresolved.md` | 原始材料清单、通用 playbook、未解项现状 |
| 静态分析 | `js-calendar-engine.md`、`jwstr-embedded-data.md`、`native-analysis.md` | JS 引擎、JWSTR 解包、native 层 |
| 深挖 | `js-engine-deep-dive.md`、`as3-config-binding.md`、`native-residual.md`、`data-residual.md`、`data-completion-2026-11-29.md` | 四路深挖成果与数据落仓 |
| 第一档逆向 | `laiyin-selfmutagen.md`、`late-zi-four-modes.md`、`leap-month-three-modes.md` | 来因宫/宫干自化、晚子时四档、闰月三法的开关→代码链（2026-11-29 三项） |
| 三残项 | `feixing-chain.md`、`shensha-methods.md`、`calibration-precision.md` | 体系分支、神煞族、校准表 |
| 动态验证 | `dynamic-env.md`、`dynamic-env-verification.md`、`dynamic-verification-done.md`、`route-b-emulator-verification.md`、`arm64-emulator-frida-setup.md` | 环境实测、路线 A/B 方案 |
| 复刻与预言机 | `pc-engine-reimplementation.md`、`oracle-injection-and-mlk.md` | PC 2.0.15 明文源码复刻 TS 引擎与 216 例内核对拍；SWF P-code 注入、`.mlk` 破译与 `adl.exe` 预言机方案 |

---

## 六、路径有效性自检

新增或修改文档后，运行验证脚本确认所有反引号路径引用真实存在：

```bash
cd /home/swix/Code/TypeScriptProjects/purplestar-astrology
python3 docs/apk-reverse/check-paths.py
```

脚本会列出每个 `.md` 里反引号包裹的仓库路径引用，标出不存在的路径（白名单排除 Android 设备路径、`/home/swix/Android/Sdk` 外部依赖、纯环境事实绝对路径）。**新增产物挪位置后，务必同步改所有引用它的文档并复跑脚本。**
