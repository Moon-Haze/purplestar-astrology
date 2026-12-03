# 文墨天机原版预言机闭环与 1,000 例 1:1 实盘对拍记录

> 本文记录 2026-12-02 借助 AIR 51.5.1 SDK 打通文墨天机 PC 2.0.15 原版排盘引擎无头运行环境、完成 1,000 例（70,000 颗星）1:1 逐字段实盘对拍，并将整套运行环境与脚本收进仓库内的完整过程。
>
> 证据标注沿用本目录惯例：`observed` = 命令/日志/脚本输出直接读到；`inferred` = 基于实测现象推断。
> 前置探索（Wine 死路 / 模拟器签名墙 / P-code 注入 / `.mlk` 格式破译）见 [oracle-injection-and-mlk.md](oracle-injection-and-mlk.md)；TS 排盘引擎复刻与 216 例本仓内核对拍见 [pc-engine-reimplementation.md](pc-engine-reimplementation.md)。

---

## 一、从 P-code 注入到 `Loader.loadBytes` 反射方案的转向

此前探索的三条动态路线分别受阻于：Wine 下 `文墨天机.exe` 对 `App.swf` 零读取、Android 模拟器重签名 APK 触发 Harman AIR 双层签名校验、模拟器原版 `.mlk` 导入受 Android 13/14 SAF 限制（详见 [oracle-injection-and-mlk.md](oracle-injection-and-mlk.md) 第三节）。

用户手动下载 **AIR 51.5.1 Windows 版 SDK**（`AIRSDK_Windows.zip`，605 MB，含 `bin/adl64.exe`、`bin/adl.exe` 与原生 Linux 可运行的 AS3 编译器 `bin/amxmlc`）后，路线出现两次关键突破（observed）：

### 1.1 打通 Wine 下的 `adl64.exe`

直接用 `GE-Proton10-32/files/bin/wine` 启动 `adl64.exe` 会以退出码 `4` 失败。开启 `WINEDEBUG=err+all` 定位到直接原因：

```text
err:module:import_dll Library libvkd3d-1.dll (which is needed by L"C:\windows\system32\wined3d.dll") not found
...
err:module:import_dll Library d2d1.dll (which is needed by L"...\Adobe AIR.dll") not found
```

切换为本机 `/usr/share/steam/compatibilitytools.d/proton-cachyos-native/files/bin/wine`，并显式传入 `LD_LIBRARY_PATH="$PROTON_DIR/lib:$PROTON_DIR/lib64"` 后，最小测试应用 `Hello.swf`（`amxmlc` 0.36 秒编出）在 `adl64.exe` 中以 `rc=0` 正常退出并写出文本文件（observed）。

### 1.2 架构切换：无需改字节码，直接反射加载原版 `ZWDesktop.swf`

原计划通过手写 AVM2 P-code 向移动版 `App.swf` 注入轮询状态机，但移动版依赖 24 个 Android ANE 且排盘走异步 `StageWebView` 桥，维护成本高。

PC 版 `ZWDesktop.swf`（解压自 `zwd.air` 的 `FWS` 文件，15,406,419 字节）本身就是桌面 AIR 应用，零 Android ANE 依赖，且 `amxmlc` 可直接编译标准 AS3 代码。因此改用更干净的 **反射壳架构**：

1. 编写纯 AS3 驱动壳 `tools/wenmo-oracle/OracleHarness.as`，用 `amxmlc` 编译为 3.7 KB 的 `OracleHarness.swf`。
2. 在 `OracleHarness` 构造函数中用 `FileStream` 读入同目录未改动的原版 `ZWDesktop.swf`，配置 `LoaderContext(false, ApplicationDomain.currentDomain)` 与 `allowCodeImport = true`，通过 `Loader.loadBytes()` 载入当前应用域。
3. 载入完成后，通过 `ApplicationDomain.currentDomain.getDefinition(...)` 反射取得三个核心类：
   - 全局状态单例：`...352410K.GlobalVars.instance()`
   - 常量表单例：`...352410K.GlobalConsts.instance()`
   - 排盘主类：`...353429K.WenMoTianJiK081446053E155661434B4BB7037CD04099AD9C353419K`（`zwpan`，无参公开构造）

这条路径不修改原版 SWF 一字节，不启动 `ZWDesktop` 界面或 `StageWebView`，支持原生 `try/catch` 与循环批处理。

---

## 二、调用文墨排盘与导出接口的关键参数

直调 `zwpan` 时实测踩过三处细节，均已从 PC 反编译源码核实并解决（observed）：

1. **语言代码必须为 `"zh-CN"`**：`GlobalConsts.as:699` 按 `vars.cfg_lang` 做 `switch`，分支值是 `"zh-CN"` / `"zh-CHT"`，写成 `"zh-CHS"` 会落空返回 `null`，导致导出文本时 `TextField.appendText` 抛 `Error #2007`。
2. **无头加速开关**：排盘主方法 `WenMoTianJiK081412D80B0A5E3F034E839DBE259591415122352375K()`（跳过立春重算，直接按已写入的农历年干支/月/日/时支排盘）内部在调用 `drawSelf()` 前检查 `vars.WenMoTianJiK0812552DF2EC14832C4DA6885F43B6CCE21506352218K`。将该开关置为 `true` 后，引擎在纯内存中算完十二宫与全部星曜即直接返回，跳过图形渲染。
3. **描述符与配置项**：
   - `app.xml` 需声明 `<versionLabel>2.0.15</versionLabel>`，供原版 AI 文本导出读取版本号。
   - 对齐本仓默认口径：`vars.WenMoTianJiK081255F7D066CE00254EAC914C6C78CB416DB6352218K = "4"`（亮度 `XD2`）、`vars.WenMoTianJiK081229E1E1A38E62D24378A47B0E09EF154512352192K = 2`（三合派全星）、`vars.panType = 1`（天盘）。
   - 写入同目录结果文件时用 `new File(File.applicationDirectory.resolvePath(name).nativePath)` 绕开 `app:/` 只读沙箱，同时保持零绝对路径硬编码。

单样本冒烟（`1952-06-24 00:00 女`，壬辰年闰五月初三子时）调用 `pan.WenMoTianJiK081412CC425C78669B4CC393C5CCBDA2C5AF4A352375K(false, false)`，直接产出 3,290 字的文墨 2.0.15 原版 AI 结构化文本（含安星码 `8GTfB`、基本盘面、十二宫主辅杂曜、亮度、生年四化、自化、岁前/将前/长生/博士十二神、大限/小限/流年），落盘 `.wenmo-oracle/sample0-out.txt`。

---

## 三、1,000 例 1:1 全字段实盘对拍结果

使用仓库内脚本 `npx tsx tools/wenmo-oracle/verify-oracle.ts` 构造 1,000 例样本（前 16 例为 `.wenmo-oracle/benchmark-samples.json`，后 984 例按 1950–2026 年份、12 月份、13 时辰档含晚子时、男女与 30 个闰月均匀铺开），一次 `adl64.exe` 启动在 **2.8 秒内**跑完 1,000 例文墨原版引擎（含前 16 例完整原版 AI 文本，结果 8.4 MB 落盘 `.wenmo-oracle/batch-out.json`），随后与 `scripts/wenmo-pan/` 逐项比对（observed）：

| 对拍维度 | 检验规模 | 一致数 | 差异说明 |
| --- | --- | --- | --- |
| 盘面锚点（命宫 / 身宫 / 五行局 / 命主 / 身主 / 子年斗君） | 1,000 × 6 | 6,000 / 6,000 | 0 差异 |
| 宫位基础（十二宫干 / 宫名 / 身宫标记 / 大限起止 / 小限前 5 岁） | 1,000 × 12 × 5 | 60,000 / 60,000 | 0 差异 |
| 四组十二神（长生 / 博士 / 岁前 / 将前） | 1,000 × 12 × 4 | 48,000 / 48,000 | 0 差异（注：文墨原文用繁体「將星」，比对时归一为「将星」） |
| 全部 70 颗原局星落宫（14 主 + 14 辅煞 + 42 杂曜） | 70,000 颗 | 70,000 / 70,000 | **0 差异** |
| 生年四化（禄 / 权 / 科 / 忌落星与宫位） | 1,000 × 4 | 4,000 / 4,000 | 0 差异 |
| 其余 69 星亮度（等级与中文） | 69,000 颗 | 69,000 / 69,000 | 0 差异 |
| 子时地劫亮度（ID 28，落亥宫） | 154 例为子时 | 0 / 154（已知原版 bug） | 见下方 3.1 节 |
| **综合整盘（排除文墨自身子时地劫越界 bug）** | **1,000 例** | **1,000 / 1,000（100%）** | 逐字一致 846/1000，余 154 例仅此一处 |

### 3.1 实盘抓出的文墨原版越界 Bug（子时地劫无亮度）

PC 2.0.15 反编译源码 `WenMoTianJiK...353419K.as:2213-2226` 的地劫安星逻辑为（observed）：

```actionscript
var _loc4_:int = int(vars.bz[7]); // 1-based 时支：子时 = 1
var _loc1_:int = _loc4_ - 1;      // 子时 -> 0
_loc3_ = int(gcs.GC._AX_SB_QS[28][_loc1_]); // 先查第 0 列（占位列 = 0）！
if(_loc1_ >= 1) {
   gong[_loc1_].addFuStar(28, _loc3_);
} else {
   gong[12].addFuStar(28, _loc3_); // 落亥宫（12）却带入了第 0 列的 0（无亮度）
}
```

当生时为子时（早子或晚子，共 154 例）时，地劫落亥宫，但文墨在折回 12 宫之前就查了 `SB[28][0] = 0`，因此原版输出中子时地劫不带亮度；前一日在 Android 模拟器 2.5.26 真机截图里辛亥交友宫同样显示「地劫」下方无亮度，说明该越界 bug 一直延续到了移动专业版 2.5.26（observed）。我们的 TS 库 `scripts/wenmo-pan/` 先把地支归一到 `11`（亥）再查 `SB[28][12] = 2（旺）`，属于修复了原版查表越界，未刻意复刻该 bug。

---

## 四、项目内运行环境与一键复现方式

所有运行环境、工具源码与基准数据均已迁入本仓库内部，不再依赖 `~/wmtj-work/` 等外部路径：

| 位置 | 入 git | 内容 |
| --- | --- | --- |
| `tools/wenmo-oracle/OracleHarness.as` | 是 | 无头批量反射预言机 AS3 源码（全用相对 `File.applicationDirectory`，无绝对路径） |
| `tools/wenmo-oracle/app.xml` | 是 | AIR 51.5 描述符模板 |
| `tools/wenmo-oracle/run-oracle.sh` | 是 | 编译 `OracleHarness.as` 并经 `proton-cachyos-native` 驱动 `.wenmo-oracle/airsdk/bin/adl64.exe` |
| `tools/wenmo-oracle/verify-oracle.ts` | 是 | 生成 1,000 例 `batch-in.json`、调用 `run-oracle.sh` 并对 `scripts/wenmo-pan/` 做 1:1 逐字段验收 |
| `.wenmo-oracle/` | 否（`.gitignore`） | 本地二进制运行环境与基准产物：`airsdk/`（AIR 51.5.1，1.4 GB）、`wineprefix/`（759 MB）、`ZWDesktop.swf`（15 MB）、`batch-in.json`、`batch-out.json`（8.4 MB）、`sample0-out.txt`、`benchmark-samples.json`、`benchmark.mlk`、`benchmark-mobile.mlk`、`wenmo-ts-benchmark-output.json` |

### 复现命令（仓库根执行）

```bash
# 全流程：重新生成 1,000 例输入 -> 编译并运行文墨原版引擎 -> 与 scripts/wenmo-pan/ 逐字段对拍
npx tsx tools/wenmo-oracle/verify-oracle.ts

# 仅复核已有 .wenmo-oracle/batch-out.json（不重新启动 Wine/ADL）
npx tsx tools/wenmo-oracle/verify-oracle.ts --no-run
```

上述全流程已在迁入项目后实跑验证通过（2026-12-02，observed）：编译 0.44 秒、1,000 例原版排盘 2.84 秒、1:1 对拍 **1000/1000 通过**。

---

## 四、扩展至全库：674,976 条 100% 对拍（2026-12-02 补齐）

`verify-oracle-full.ts`（同目录）把对拍从 1,000 例扩展到**全库**：读取 `db/dataset/samples.parquet` 全部 674,976 条生辰，TS 侧 `paipan()` 逐条重排，与 `db/wenmo-dataset/` 双 Parquet（文墨原版引擎全量输出）逐字段比对。分 13 个 `sample_id` 区间并行（12 片 + 尾段补齐），约 10 分钟跑完。

### 4.1 最终结果（observed）

| 指标 | 数值 |
| --- | --- |
| 全库处理 | **674,976 / 674,976（100%）** |
| 逐字一致（含文墨自身 bug） | 618,728（91.67%） |
| **排除已知文墨口径外项后一致** | **674,976 / 674,976（100%）** |
| 星曜落宫验证 | 674,976 × 70 = **47,248,320 颗，零差异** |
| 唯一差异类别 | 子时地劫 `SB[28][0]=0` 越界 bug：**56,248 例**（= 全库 ÷ 12，每 12 条恰 1 条子时，数学预期精确吻合） |
| 宫干自化标记（本仓纪律禁用项，跳过比对） | 4,863,780 颗 |
| 其余未解释差异 | **0** |

差异明细 JSON 在 `.wenmo-oracle/verify-out/diff-*.json`（13 份）。

### 4.2 途中修过的两处对拍脚本笔误（非引擎差异）

1. `ziwei_pos` / `douJun` 多减一次 1：BatchOracle 序列化时已是 0-based，初版对拍脚本误当 1-based 再减；
2. 星曜签名比对格式不一致：文墨串解析签名 `旺:`（带空字段冒号）vs TS 拼接 `旺`——统一为 `亮度+生年四化` 拼接。

另有一处环境坑复证：本机 `ls` 为 `eza --git-ignore` 别名，并行分片循环里枚举 `.gitignore` 覆盖目录会静默得到空列表，必须用 `find`（AGENTS.md 既有告诫）。

### 4.3 结论

`scripts/wenmo-pan/` 与文墨天机 PC 2.0.15 原版引擎在**全库 674,976 条**（1950–2026 每一生辰 × 12 时辰 × 男女 × 闰月）上 100% 逐字段一致——差异仅两类：文墨自身越界 bug（修复）与本仓纪律禁用的宫干自化内嵌标记（刻意不复刻）。复刻完成度在此口径下为 **100%**。
