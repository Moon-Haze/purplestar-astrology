# 动态预言机路线实测、SWF 字节码注入与 `.mlk` 格式破译

> 本文记录 2026-11-30 至 2026-12-01 为构建文墨天机「真机排盘预言机（Oracle）」所做的全部动态路线排查、SWF P-code 字节码注入工具链、`.mlk` 命例库格式破译，以及收敛到 AIR SDK `adl.exe` 路线的过程。
>
> **2026-12-02 闭环更新**：AIR 51.5.1 SDK 到位后，最终采用更简洁的 `amxmlc` + `Loader.loadBytes()` 反射加载 PC 原版 `ZWDesktop.swf` 方案（无需改字节码），在 `proton-cachyos-native` Wine + `adl64.exe` 下 2.8 秒跑完 **1,000 例**并与 `scripts/wenmo-pan/` 完成 100% 1:1 全字段对拍；运行环境与脚本已全部迁入 `.wenmo-oracle/` 与 `tools/wenmo-oracle/`。详见 [oracle-validation-1000-2026-12-02.md](oracle-validation-1000-2026-12-02.md)。
>
> 证据标注沿用本目录惯例：`observed` = 命令/日志/二进制实测读到；`inferred` = 基于实测现象推断；`unknown` = 尚未验证。
> 配套代码复刻与 216 例内核对拍记录见 [pc-engine-reimplementation.md](pc-engine-reimplementation.md)；旧定论与纠错索引见 [conclusions.md](conclusions.md)。

---

## 一、目标与四条动态路线总览

为了将自研 TypeScript 排盘库（`scripts/wenmo-pan/`）与文墨天机真机输出做 1:1 字段级对拍，我们先从本仓 674,976 条语料库抽样选出 16 个生辰（覆盖 12 时辰、4 个闰月、5 个年代），保存在外部工作目录 `~/wmtj-work/benchmark-samples.json`，并已导出 TS 侧排盘与 2026 流运基准结果 `~/wmtj-work/wenmo-ts-benchmark-output.json`。

围绕「如何批量驱动文墨本体产出这 16 个生辰的结构化文本」，本轮依次实测了四条路线：

| 路线 | 目标运行环境 | 当前结论 | 核心实测证据（observed） |
| --- | --- | --- | --- |
| 1. Wine 跑 PC 版 `文墨天机.exe` | GE-Proton Wine | 死路（放弃） | `WINEDEBUG=+file` 显示 exe 对 `App.swf` 打开 `GENERIC_READ` 后 `NtReadFile` 次数恒为 0；`fscommand("quit")` 探针与本地 HTTP ping 均无触发；AIR COM marshalling 报错 `0x80004002` |
| 2. Android 模拟器重签名 APK 注入 | x86_64 API 34 AVD (`emulator-5554`) | 签名墙拦截（暂弃） | 重签 APK 启动即被 Harman AIR 33 双层校验自杀（`logcat`: `Security warwning: invalid license or package`）；校验位于 `libCore.so` 与 `classes2.dex` 两处 |
| 3. Android 模拟器原版 App UI 自动化 | `emulator-5554` 原版 2.5.26 | 半通，用户明确不走 UI | 原版可手动排盘并渲染命盘；但 `.mlk` 导入在 Android 13/14 下连自导出文件回导也失败（SAF 兼容故障）；「列印分享」无打印服务无响应；「AI 分析」在紫占分类下仅切换宫位视角未弹复制窗 |
| 4. AIR SDK `adl.exe` 跑双注入 SWF | Wine + AIR SDK 33.1.x | 主攻路线（已就绪，仅缺 SDK） | `adl.exe` 为开发调试器、不做签名校验；双注入 SWF 与 `application.xml` 已落盘 `~/wmtj-work/adl-app/` 并经 P-code 回导验证；等待用户手动下载 Windows 版 AIR SDK zip |

---

## 二、FFDec P-code 字节码注入工作流与 ZWS 容器格式

早期尝试用 FFDec 的 `-importScript` 或 `-replace` 做 AS3 源码级替换，均在编译阶段失败。报错为 `WenMoTianJiK081446053E155661434B4BB7037CD04099AD9C353560K is not an existing type`（observed，见 `~/wmtj-work/importscript.log`）——FFDec 的 AS3 直接编辑器无法解析经过混淆的超类与受保护成员访问，源码级重编译此路不通。

后续改走 **P-code 字节码层注入**，完全绕开 AS3 编译器，全链已跑通并经回导验证。

### 2.1 PC 版 `ZWS` 容器实测布局

PC 版 `App.swf`（11,898,412 字节）与 `ZWDesktop.swf`（11,812,229 字节）均以 `ZWS` 开头（observed）。此前曾误判为私有加密头，实测确认这是 **Adobe 官方 LZMA 压缩 SWF（SWF v44）**，并非私有加密：

- 头部 17 字节布局（observed）：
  - `0..2`：魔数 `ZWS`
  - `3`：SWF 版本字节 `0x2c`（44）
  - `4..7`：小端 `u32`，解压后完整 `FWS` 长度（如 `App.swf` 为 `15590536`）
  - `8..11`：小端 `u32`，压缩流长度（`props` 5 字节 + raw LZMA1 字节数）
  - `12..16`：LZMA 属性头 5 字节 `5d 00 00 20 00`（`lc=3, lp=0, pb=2`，字典 `0x200000`）
  - `17..`：raw LZMA1 压缩流
- **关键坑点**：raw LZMA1 压缩的负载是 **剔除了 `FWS` 前 8 字节头（`FWS` + ver + len）的剩余字节**（observed：`raw-decode len = 15590528`，与 `ffdec -decompress` 产物 `15590536` 的 `[8:]` 逐字节相等）。
- 双向工具已就绪：
  - 解压：`java -jar ~/wmtj-work/tools/ffdec/ffdec.jar -decompress in.swf out-plain.swf`
  - 重打包：`~/wmtj-work/zws-pack.py`（`pack` / `unpack` 双向 roundtrip 验证 MD5 完全一致，observed）。
- 注意 FFDec CLI 的 `-compress` 参数坑：`-compress <in> <out> lzma` 会把第二个路径误当压缩算法；写成 `-compress lzma <in> <out>` 又会产出 JPEXS 私有 `ZFX` 头而非标准 `ZWS`，因此打包回 `ZWS` 必须走 `zws-pack.py`。

### 2.2 `ffdec_lib` P-code 注入器（`WmtOraclePatcher.java`）

利用 FFDec 自带的 `ffdec_lib.jar` 编写命令行补丁器 `~/wmtj-work/WmtOraclePatcher.java`（用法：`WmtOraclePatcher <in.swf> <out.swf> <pcode.asm> <className> [methodName]`），总结出五条踩坑后才跑通的硬规则（均为 observed）：

1. **DoABC 标签类**：SWF 中的 ABC 标签为 `DoABC2Tag`（`tag.getId() == 82`），强转 `DoABCTag` 会抛 `ClassCastException`。
2. **方法体定位**：`abc.findBodyByClassAndName` 可能因包名匹配遗漏；改为遍历 `abc.bodies`，按 `abc.method_info.get(b.method_info).getName(abc.constants)` 精确匹配类名（构造函数）或方法名。
3. **自动补常量池**：调用 `ASM3Parser.parse(abc, reader, null, missingSymbolHandler, target, methodInfo)` 时必须提供 `MissingSymbolHandler` 且所有回调（`missingString` / `missingInt` / `missingUInt` / `missingDouble` / `missingFloat` / `missingFloat4` / `missingDecimal`）返回 `true`，否则新增字符串（如 `"oracle-in.json"`）会报 `Unknown String`。
4. **调大栈与寄存器上限**：原构造函数只有 `max_stack=1, max_regs=1`；注入指令若用了 `setlocal1`..`setlocal 8`，必须显式调大 `target.max_stack` 与 `target.max_regs`（如至少 16），否则 AVM2 verifier 会在加载时拒绝方法体。
5. **强制重序列化与正确保存重载**：
   - `target.setCode(newCode)` 之后，必须同时写 `target.setCodeBytes(newCode.getBytes())` 并对所在 `DoABC2Tag` 调 **`setModified(true)`**；不标 `setModified(true)` 时，`SWF.saveTo` 会直接拷贝旧 tag 原始字节，产出文件与输入 MD5 完全一致。
   - 保存必须调用单参 **`swf.saveTo(fos)`**；调用三参 `swf.saveTo(fos, true, true)` 会触发 Harman 加密封装，输出变成 `GFX` 头。

---

## 三、三条受阻路线的实测取证

### 3.1 Wine 跑 PC 版（定性：死路）

本机通过 GE-Proton 10-32 的 Wine 在 `~/wmtj-work/wineprefix` 中安装了 Adobe AIR 33.1.1.744 与文墨天机 PC 版。排查过程与结论（全部 observed）：

- 安装目录 `C:\Program Files (x86)\ziwei001\文墨天机\` 下包含 `文墨天机.exe`（186,368 字节）、`App.swf`（11,898,412 字节）、`assets/`、`META-INF/`。
- 检查 `文墨天机.exe` PE 节表与字符串：仅导入 `AppEntryWinMain` 等标准 AIR launcher 符号，无内嵌 SWF 签名（`FWS`/`CWS`/`ZWS`/`GFX` 均未命中），也不含 `zwd.air` 的 `META-INF/AIR/hash` 或 `App.swf` 的 SHA-256/SHA-1/MD5 摘要。
- 在 `App.swf` 上分别部署文件写入探针（`FileStream` 写 `C:\oracle-probe.txt` / `userDirectory` / `applicationStorageDirectory`）、网络探针（`URLLoader` 访问 `http://127.0.0.1:9527/ping`）和最小 `fscommand("quit")` 探针，均重打包为合法 `ZWS` 后运行。结果全部超时（exit 124），无文件落盘、无 HTTP 连接、无快速退出。
- 开启 `WINEDEBUG=+file` 追踪原始 `App.swf` 的文件句柄，确认 `文墨天机.exe` 虽然多次以 `GENERIC_READ` 打开 `App.swf`，但所有对应句柄上的 **`NtReadFile` 计数全部为 0**，且未建立 `NtCreateSection` 映射。
- 日志 `~/wmtj-work/wmtj-app.log` 同时记录了大量 `err:ole:marshal_object ... 0x80004002` 与 `wined3d/dxgi` 缺失报错；此前看到的 `ELS` 与 `#ApplicationUpdater` 目录改动属于 AIR 安装器与运行时初始化行为，并非 `App.swf` 业务代码执行。

结论：PC 版在当前 Wine 环境下从未真正加载运行 `App.swf`，停止投入。

### 3.2 Android 模拟器重签名 APK 注入（定性：双层签名校验拦截）

从运行中的模拟器拉取原版安装包 `/tmp/wmtj-base.apk`（39,188,674 字节，MD5 `b3ab85d9f09987c5d90a367a08e89e4f`，与旧文档一致）。

- 移动版 `assets/App.swf` 为标准 `CWS3`（zlib 压缩、无加密，13,168,450 字节；解压为 `FWS3` 15,889,908 字节，文档类 `ZWMobilePro`）。
- 使用 `WmtOraclePatcher` 向 `ZWMobilePro` 构造函数注入 27 条指令探针，重新 zlib 压回 `CWS3`，替换进 APK，`zipalign` 对齐后用 `~/wmtj-work/debug.keystore` 签名并安装至 `emulator-5554` 成功。
- 启动后进程秒退，`logcat` 捕获明确拦截日志（observed）：

```text
I AdobeAIR: Security warwning: invalid license or package - application may have been modified after packaging
E AdobeAIR: Security warning - invalid license
E AdobeAIR: Your application package may have been modified
I ActivityManager: Process air.com.ziwei001.zwmobilepro (pid 8518) has died: prcp TRNB
```

- 扫描全包确认校验分布于两层（observed）：
  - Native 层：`lib/arm64-v8a/libCore.so` offset `0xfb2419`（含原样拼写 `Security warwning: invalid license or package...`）
  - Java 层：`classes2.dex` offset `0x1aefff`（含 `Security warning - invalid license\nYour application package may have been modified`）

绕过它需要同时修补 21 MB 的 arm64 native 库与 DEX，成本高且非必须，转而选用无签名校验的 AIR SDK `adl.exe`。

### 3.3 Android 模拟器原版 App UI 实测（定性：手工可用，但用户不走 UI）

重新装回原版未签名改动的 APK 后，`emulator-5554` 可完整启动并排盘（observed，截图验证了 `1952-06-24 00:00 男` 闰五月初三子时、阳男水二局、命宫丙午的渲染结果），实测确认了三处 UI 限制：

1. **触摸事件坑**：该 headless API 34 模拟器上 `adb shell input tap` 无效，必须用带 2px 位移的 `adb shell input swipe x y (x+2) y 120` 触发点击。
2. **`.mlk` 导入在 Android 13/14 上失效**：用 App 自己新增一条命例并「匯出命例」得到原厂文件 `文墨天機命例庫_2026-12-1-22-37-47.mlk`，再将该原厂文件原样通过「匯入命例」选回（无论放在 `Download` 还是 App 自有目录 `001文墨天机/命例库`），依然报错「匯入失敗」（observed）。这证实故障在 App 对 Android 13/14 SAF `content://` URI 的兼容层，而非文件格式。
3. **导出入口受限**：「列印分享」在无打印服务的模拟器下静默无响应；「AI 分析」在当前紫占分类命例上表现为盘面视角切换开关，未弹出复制对话框。

用户已明确表示不走 UI 自动化路线，该路线停止。

---

## 四、`.mlk` 命例库格式完全破译（PC 与移动版同密钥）

此前在 `pc-engine-reimplementation.md` 初稿中曾推断「手机版使用与电脑版不同的 DES 密钥」。2026-12-01 实测从模拟器 2.5.26 导出的两份真机文件 `/sdcard/001文墨天机/命例库/文墨天機命例庫_2026-12-1-22-37-47.mlk`（500 字节）与 `sample.mlk`（371 字节），**彻底推翻该旧判**——PC 与移动版共用同一把密钥和嵌套格式（observed）。

### 4.1 编码规范（已实测双向解包与打包）

```text
mlk_bytes = lzma_alone_explicit_size(
    hex_lowercase(
        DES_ECB_encrypt(
            PKCS5_pad(
                base64(str(count)) + b"\\ " + base64(lzma_alone(cases_json_utf8))
            ),
            key = b"56965747"
        )
    )
)
```

实测确认的三个细节（observed）：

1. **密钥**：`b"56965747"`（即 PC `GlobalConsts.as` 中 `ENCSS` 字符串 `5696574738632983` 的前 8 字节），DES-ECB 模式 + PKCS5 填充，密文转小写十六进制 ASCII 串。
2. **LZMA 参数与显式长度坑**：
   - 压缩参数为 `FORMAT_ALONE`，`lc=3, lp=0, pb=2`，字典大小 `0x100000`（头 5 字节 `5d 00 00 10 00`）。
   - **关键坑点**：Python `lzma.compress(..., format=lzma.FORMAT_ALONE)` 默认在头部 bytes `5:13` 写入 `ffffffffffffffff`（未知大小）；而 App 导出的真机文件写入的是 **显式 8 字节小端未压缩字节数**（如 `e0 02 00 00 00 00 00 00` = 736）。手工造 `.mlk` 时必须把外层 bytes `5:13` 覆写为 `struct.pack('<Q', len(hex_bytes))`。
3. **`cases_json` 字段 schema**（从真机导出解出，observed）：
   - `id`：序号字符串（`"1"`, `"2"`, …）
   - `na`：姓名（如 `"bench00"`）
   - `se`：性别（`"1"` = 男，`"2"` = 女）
   - `bi`：公历生辰，格式 `"YYYY-M-D H:M"`（无前导零，如 `"1952-6-24 0:0"`）
   - `jd`：经度字符串（如 `"120"`）
   - `tz`：时区标签（如 `"+8.00 區（中國標準時間）"`）
   - `ct`：历法类型（`"1"` = 公历），`ta`：分类号（`"7"`），`no`：备注，`zz`：`-1`
   - `cat1`–`cat15`：15 个分类标签名

按此规范已生成 16 例移动版命例库 `~/wmtj-work/benchmark-mobile.mlk`（710 字节，roundtrip 解码验证 `count=16` 与 JSON 完整还原，observed）。

---

## 五、AIR SDK `adl.exe` 主攻路线与双注入状态机

由于 `adl.exe`（Adobe AIR Debug Launcher）面向开发调试、直接加载未打包的 `application.xml` + `App.swf` 且不做签名校验，成为当前唯一无需破解 native 签名墙、又完全脱离 UI 的批量排盘通路。

### 5.1 移动版 2.5.26 关键符号映射（与 PC 2.0.15 对照）

全部方法名均从 `mobile-plain.swf` 的 FFDec P-code 导出中核实（observed）：

| 角色 | 移动版 2.5.26（`assets/App.swf`） | PC 版 2.0.15（`ZWDesktop.swf`） | 说明 |
| --- | --- | --- | --- |
| 文档类 | `ZWMobilePro`（继承 `WenMoTianJiK9314K:WenMoTianJiK95ACK`） | `ZWDesktop`（继承 `...353565K:...353560K`） | 入口构造函数 |
| 排盘入口（7 参） | `WenMoTianJiK9283K:WenMoTianJiK95AAK` → `WenMoTianJiK5233K(false, sex, 0, birth, jd, 8, -1)` | `...353564K` → `WenMoTianJiK081228E58E2E...352191K(...)` | 7 个参数类型与顺序完全一致 |
| 命盘实例字段 | `protected var zwpan:WenMoTianJiK9367K`（工厂 `WenMoTianJiK5142K()`） | `protected var zwpan:...353419K` | `5142K()` 为纯 `new`，无前置依赖 |
| 结构化文本导出 | `WenMoTianJiK93C9K:WenMoTianJiK9367K` → `WenMoTianJiK2591K(Boolean, Boolean) : String` | `...353419K` → `WenMoTianJiK081412CC425C...352375K(Boolean, Boolean) : String` | 返回 AI / 剪贴板用的整盘结构化文本 |
| 状态机宿主方法 | `WenMoTianJiK9314K:WenMoTianJiK95ACK` → `WenMoTianJiK4896K() : void` | — | 原为 22 行无参刷新方法，被覆写为轮询状态机 |

### 5.2 异步状态机设计与双注入验证

排盘入口 `5233K` 内部并非纯同步计算：它会经由 `StageWebView` JS 桥调用 `getParam` 计算农历与四柱，异步回调 `54CF7451`（PC 侧名称）后才填充 `zwpan` 数据（observed）。因此不能在构造函数里调用完 `5233K` 立刻同步读 `2591K`。

为了在不手写 AVM2 匿名闭包、不新增类 trait 的前提下实现异步轮询，本方案采用 **AS3 绑定方法引用作事件监听器** 的双注入设计：

1. **第一处注入（`ZWMobilePro` 构造函数，11 条指令）**：
   - 执行 `constructsuper 0` 后，注册 `this.addEventListener(Event.ENTER_FRAME, this.WenMoTianJiK4896K)`。
2. **第二处注入（`WenMoTianJiK95ACK.WenMoTianJiK4896K`，113 条指令）**：
   - 每帧检查 `File.applicationStorageDirectory.resolvePath("oracle-in.json")` 是否存在；不存在则直接 `returnvoid`。
   - **阶段 1（`oracle-step.txt` 不存在）**：用 `FileStream` 同步读取 `oracle-in.json` → `JSON.parse` 取 `sex`/`birth`/`jd` → 写 `oracle-step.txt` 防重入 → 调用 `this.WenMoTianJiK5233K(false, sex, 0, birth, jd, 8, -1)`。
   - **阶段 2（`oracle-step.txt` 已存在）**：每帧轮询 `txt = this.zwpan.WenMoTianJiK2591K(true, true)`；当 `txt != null && txt.length >= 80` 时，同步写入 `applicationStorageDirectory/oracle-out.txt`，再调 `NativeApplication.nativeApplication.exit(0)` 退出进程。

双注入已用 `WmtOraclePatcher` 依次执行并经 FFDec P-code 回导核验（observed）：`ZWMobilePro.pcode` 含 `ENTER_FRAME` 监听与 `addEventListener`，`WenMoTianJiK95ACK.pcode` 含 7 处 `oracle-in`/`oracle-out`/`WenMoTianJiK5233K` 特征指令。

### 5.3 已就绪的本地产物与下一步

当前外部工作目录 `~/wmtj-work/`（不入 git）已备齐以下运行件：

- `~/wmtj-work/adl-app/App.swf`（15,890,045 字节，双注入完成、已验证）
- `~/wmtj-work/adl-app/application.xml`（AIR 33.0 描述符，`id=com.wmtj.oracle`）
- `~/wmtj-work/adl-oracle-in-sample.json`（首例探针输入 `{"sex":1,"birth":"1952-6-24 0:0","jd":120}`）
- `~/wmtj-work/WmtOraclePatcher.java`（通用 P-code 注入器）与 `~/wmtj-work/zws-pack.py`（ZWS 打包器）
- `~/wmtj-work/benchmark-samples.json`（16 例生辰）与 `~/wmtj-work/wenmo-ts-benchmark-output.json`（TS 侧 16 例排盘输出）

**当前唯一外部阻塞**（observed）：本机无法解析 `airsdk.harman.com`，且 Adobe 旧 CDN `airdownload.adobe.com` 已 301 重定向至退役公告页，无法自动拉取 SDK。待用户手动下载 **AIR SDK 33.1.1.744（或任意 33.1.x）Windows 版 zip** 放到 `~/wmtj-work/` 后，按以下四步即可收口：

1. 解压 SDK 至 `~/wmtj-work/airsdk/`，取得 `bin/adl.exe`。
2. 在 Wine 中运行 `adl.exe ~/wmtj-work/adl-app/application.xml`，验证单条 `oracle-in.json` → `oracle-out.txt` 产出并自动退出（若 `StageWebView` 在桌面 profile 下有兼容差异，记录日志并调整状态机或改用 PC SWF 同款双注入）。
3. 编写循环驱动脚本，依次跑完 `benchmark-samples.json` 全部 16 例，汇总保存真机结构化文本。
4. 编写对拍脚本，将 16 例真机导出与 `~/wmtj-work/wenmo-ts-benchmark-output.json` 逐宫逐星逐四化对拍，把差异项回写到 `scripts/wenmo-pan/` 与本文档。
