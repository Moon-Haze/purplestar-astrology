# 文墨天机专业版 2.5.26 — native 层残项补充取证

> 一句话结论：五个残项啃完了三个半。三个「能确定」的结论——29 个 init_array 槽全是 AIR 运行时的 C++ 静态初始化包装器、没有浏览器引擎被打包进 APK、签名证书是「文墨天机」自签名字段；两个「定不死」的——AIR 精确 SDK build 号只能到 `51.3.2.2` 这个 token、OverrideAir ANE 只做 ANE 授权/依赖覆盖与调试跟踪，与排盘无关。没有一项挖出紫微业务代码，native「不值得反编译」的原判断不变。

分析对象：`apk/WMTJ-Pro64-2.5.26.apk`（仓库根相对路径；包名 `air.com.ziwei001.zwmobilepro`，SHA-256 `b087ab577004c2555c654eb6b7c0789571baa7dedc8bda96af1b3900401579b6`，39188674B）。本文是 [native-analysis.md](native-analysis.md) 的续篇，只补它没啃完的残项，不重复已述内容。AS3 源码行号口径同 native-analysis.md（as-src2 副本，见 [path-convention.md](path-convention.md)）。

**取证条件**：本机 REA（rea-agents 6.10.1）的 target-free 工具可用，但 Ghidra / Hopper / IDA / Kuna 全部不可用，`binary_session` 确认没有反编译引擎——**出不了伪代码**。所以这里走的是「REA 结构读取 + shell 静态取证（readelf / strings / llvm-objdump / androguard / unzip）」的路子：能看到 ELF 段、动态符号、机器码的 `bl` 调用目标、APK 声明的证书字段、文件的字节内容，看不到高级语义。

标注口径：**observed**＝工具实测直接读到；**inferred**＝由 observed 证据推断；**unknown**＝本次工具集判不了。Evidence ID 来自本机 REA，shell 结论给「命令 + 输出摘要」；临时脚本放在 `.wmtj-re/jwstr/`，不属于本文交付面。

---

## 一页摘要

| 残项 | 结论 | 确定度 | 关键依据 |
| --- | --- | --- | --- |
| 1. 29 个 init_array 构造器 | 全是 AIR 运行时 / libc++ 的 C++ 静态初始化包装器（注册析构、初始化 locale、图形表、正则表等），没有业务线索 | observed（调用目标）+ unknown（少数短函数语义） | `readelf -S/-x` + `llvm-objdump -d` 逐入口看 `bl` 目标 |
| 2. StageWebView 是否内嵌浏览器 | 没有打包任何 chromium / gecko / crosswalk 引擎；StageWebView 是 AIR 对 Android 系统 WebView 的桥接 | observed（无引擎证据）+ inferred（委托系统 WebView） | 全 APK 文件名/内容/strings/manifest 四路搜查 |
| 3. AIR 精确 SDK build / 编译时间 | 运行时版本 observed 为 AIR 51.3；更细只有 `51.3.2.2` token，官方 build 号与编译时间 unknown | observed + unknown | strings token 计数 + ELF notes + 内嵌 OpenSSL 编译串 |
| 4. 签名证书身份字段 | 证书声明自签名字段：C=CN / O=文墨天机软件 / OU=文墨天机 / CN=文墨天机，有效期 2014-09-15 ~ 2039-09-16 | observed（字段内容，不判真伪） | REA `inspect_apk_signature` detail=complete |
| 5. OverrideAir ANE | MyFlashLabs 的 ANE 授权/依赖覆盖工具，注册 `command` FRE 函数做 ANE id/版本登记与调试跟踪；与排盘无关 | observed | ANE 解包 + catalog/extension/platform + library.swf 解压 + DEX 反编译 |

---

## 残项 1 — libCore.so 的 29 个 init_array 构造器

**想验证什么**：此前 `inspect_native_initializers` 只报出 29 个槽、symbol 全 null（stripped）、内容 unknown。换成机器码层，看这些入口到底在做什么，有没有藏业务初始化。

**用什么工具/命令**：`readelf -S` 定位段 → `readelf -d` 看 `DT_INIT_ARRAYSZ` / `DT_FINI_ARRAYSZ` → `readelf -x .init_array` 取原始 64-bit 值 → `llvm-objdump -d --start-address --stop-address` 反汇编每个入口前 0x80 字节的 `bl` 调用目标 → `readelf -Ws` 对照动态符号表。脚本 `.wmtj-re/native/native_residual_init2.py`，输出 `.wmtj-re/native/native_residual_init2.txt`。

### 看到什么（observed）

**槽的结构**：`.init_array` 在虚拟地址 `0x13d0f58`（文件偏移 `0x13ccf58`），`DT_INIT_ARRAYSZ=224` = **28 个 64-bit 槽**；`.fini_array` 在 `0x13d1038`，`DT_FINI_ARRAYSZ=8` = **1 个槽**。合计正好 29——这就是此前那个「29」的来历：28 构造 + 1 析构，不是 29 个构造器。

28 个入口值全部落在 `.text` 起点附近（`0x29bde8` ~ `0x2a6ed8`），fini 槽指向 `0x29bddc`。字符串常量区没有 `exec init`/module name 这类提示，符号表全 stripped。

**逐入口反汇编后的 `bl` 目标**（按机器码里实际出现的调用符号归类，地址是 `llvm-objdump` 打印的调用目的）：

| 入口 | 调用到的目标 | 形态判读 |
| --- | --- | --- |
| `0x29bde8` | 3× `__cxa_atexit@plt` | 标准 C++ 静态对象析构注册 |
| `0x29be70` | 3× `__cxa_atexit` + 3× `Java_com_adobe_air_AndroidLocale_getLocalString+0x18f08` | AIR locale 静态对象注册 |
| `0x29bf1c` / `0x29bf70` / `0x29bfc4` / `0x29c0e4` / `0x29c128` / `0x29c164` | `__cxa_atexit` 和/或同一个 `AndroidLocale` 内部函数、`memset@plt` | 同上，成对出现 |
| `0x29c000` / `0x29c03c` / `0x29c05c` | `AndroidLocale` 内部函数 + `glDrawElementsInstanced+0x29520` / `0x338378` / `0x3382d4` / `0x338230` + `__cxa_atexit` | 图形/渲染相关表初始化 |
| `0x29e240` / `0x29e260` / `0x29e2b8` | `sysconf@plt` + `0x84b7b8`(`LrintfFast+0xa4470`) + `pthread_setspecific@plt` | 线程局部/运行期特征探测 |
| `0x2a43b8` | `pcre2_substring_number_from_name_8+0xdc3e8` + 2× `__cxa_atexit` | 正则库表注册 |
| `0x2a4500` / `0x2a458c` | `IAEModule_AEModule_PutKernel+0xeec` + `__cxa_atexit` + `_Znam` | Adobe AEM 模块注册 |
| `0x2a4474` / `0x2a4494` | 2× `__cxa_atexit` | 静态对象析构注册 |
| `0x29c1a0` / `0x29c1c0` / `0x29e318` / `0x2a2844` / `0x2a6e64` / `0x2a6e68` / `0x2a6e88` / `0x2a6eb0` / `0x2a6ed8` | 0x80 字节内无 `bl` | 短函数，语义未定 |
| `0x29bddc`（fini） | 3× `__cxa_atexit` | 进程退出时的 C++ 静态清理 |

动态符号表佐证（observed）：`__cxa_atexit`(UND)、`pthread_once`(UND)、`__cxa_guard_acquire/release/abort`、`__cxa_pure_virtual`、`std::ios_base::Init`、`std::locale::facet` 相关符号齐备——这是 libc++ / C++ ABI 初始化的典型配置。

### 得出什么

- **observed**：这些槽几乎全部是 `__cxa_atexit` 注册的静态对象包装器，加少量 AIR 平台内部初始化（locale、图形、正则、AEM 模块、线程局部）。调用目标里没有一处指向历法、日期、排盘、字符串表之类的业务函数。
- **unknown**：9 个短入口在 0x80 字节窗口内没出现 `bl`（可能函数体更短、也可能调用点更靠后），无法从机器码断定其具体语义——但它们在 `.text` 起点的密集初始化区、周围同批全是运行时初始化，**不硬猜成业务 hook**。
- 一句话：这个残项从「29 个 unknown」收敛成「28+1 个运行时初始化入口 + 9 个短函数语义仍 unknown」，业务价值仍为零。

---

## 残项 2 — StageWebView 是否内嵌浏览器组件

**想验证什么**：libCore.so 里有 JNI 桥接 + WebKit UA，但此前没有 chromium 库/资源佐证。到底有没有浏览器内核被打包？这决定 JWSTR 里 205KB 的 JS 引擎跑在什么内核上。

**用什么工具/命令**：四路搜查——① `find .wmtj-re/tmp/elfscan -type f` 按文件名匹配 `chromium|webkit|webview|crosswalk|xwalk|blink|gecko|mozilla`；② `find ... -type f | grep -iE '\.(so|bin|dat|pak|apk|zip|gz|lzma|7z)$'` 看 assets 下有没有二进制引擎资源；③ `grep -rlI` 全 APK 文本内容搜 `chromium|chrome/|crosswalk|xwalk|org.chromium|com.android.chrome`；④ `strings -n 4 libCore.so | grep -ic` 统计关键词并看上下文，androguard 解 manifest 查 WebView/chrome/Browser 声明。

### 看到什么（observed）

- **文件名层面**：2417 个解包文件里，命中浏览器关键词的只有 `values-night-v8.xml`（Android 资源限定符 `v8`，无关）和 5 个 so 自身文件名被 `v8` 命中；assets 下没有任何 `.so/.bin/.dat/.pak/.apk` 等引擎资源。
- **内容层面**：全 APK 文本 `grep` 对 `chromium|chrome/|crosswalk|xwalk|org.chromium|com.android.chrome` **0 命中**。
- **字符串计数**（libCore.so）：`chromium` 5、`webkit` 6、`Gecko` 4、`Chrome` 12、`WebView` 32、`StageWebView` 16；`CWebView`（Chromium WebView 类名）0、`AwContents`（Android System WebView 内部类）0、`XWalk` 0。
- **排除噪音后的真相**：唯一的裸串 `Chromium` 夹在 OpenGL 扩展名块里（`GL_ARB_blend_func_extended` / `GL_OES_standard_derivatives` / `GL_CHROMIUM_flipy` / `MapBuffer` / `Chromium` / `Discard` / `Invalidate` / `ES 3.0`……）——这是 ANGLE/GL 实现名，不是浏览器引擎标识；`chrome` 的 12 处命中全是 AIR 桌面窗口 API（`NativeWindowSystemChrome` / `systemChrome` / `DEFAULT_SYSTEM_CHROME` / `NO_SYSTEM_CHROME`）；`WebView` 的命中全是 AIR 的 StageWebView 桥接（`com.adobe.air.AndroidWebView`、`Java_com_adobe_air_AndroidWebView_dispatch*` 共 7 个、`WEBVIEW_DRAW_COMPLETE` 等）。
- **manifest 层面**：androguard 解出的 AndroidManifest 里 `WebView` / `chrome` / `Browser` 相关声明均 0。

### 得出什么

- **observed**：APK 内**没有**打包任何 chromium / gecko / crosswalk 浏览器引擎，也没有浏览器内核资源。
- **inferred**：StageWebView 在 Android 上一贯委托系统 WebView（AIR 的 JNI 桥接只是转发），JWSTR 的 JS 引擎跑在系统 WebView 提供的 JS 运行时上，而非 APK 自带的引擎。
- **unknown**：运行时实际用的是哪个 WebView 实现（Android System WebView / Chrome Custom Tab / 厂商内核），静态取证判不了——需要设备侧验证。

---

## 残项 3 — AIR 精确 SDK build 号 / 编译时间

**想验证什么**：UA 自报 51.3，版本 token 有 `51.3.2.2` / `51.3.2` 等，能否定到精确 build 号或编译时间。

**用什么工具/命令**：`strings -n 4 libCore.so | grep -oE '51\.[0-9]+(\.[0-9]+)*' | sort | uniq -c` 统计版本 token；`strings | grep -iE 'build|compiled|__DATE__'` 找编译串；`readelf -n` 看 ELF notes 上下文；`strings | grep -B3 -A3 '51.3.2.2'` 看精确 token 的语境。

### 看到什么（observed）

- **版本 token 计数**：`51.3`×8、`51.2`×4、`51.1`×4、`51.0`×4、`51.3.2.2`×1。UA 串共 4 处：`Mozilla/5.0 (Android; U; en) AppleWebKit/533.19.4 (KHTML, like Gecko) AdobeAIR/51.3`（其中 1 处把 `en` 换成 `%s`）。
- **`51.3.2.2` 的上下文**：出现在 `downloadDone` / `IsRunningInServiceContext` / `CPU_ABI` 之后、`rtmfp:` / `Adobe Flash Player;` 之前，像版本号常量，但**旁边没有 build 标识、日期或官方 release 字样**。
- **编译时间线索**：strings 里有 `OpenSSL 1.1.1q 5 Jul 2022` 和 `built on: Wed Oct 5 16:56:28 2022 UTC`，上下文是 Adobe 构建路径 `/data/home/ukinanfr/Adobe/tools/platform/android/host-linux/sdk27/ndk-bundle/...`（android-arm64）——这是**内嵌 OpenSSL 库**的编译时间，不是 AIR SDK 的编译/发布日期；不能张冠李戴。另有历史版权串 `2010-12-07 20:14:09 a586a4deeb25330037a49df295b36aaf624d0f45` 与 `AdobeIP#A0000904_Flash Player 10.1 / AIR2`。
- **ELF notes**（`readelf -n`）：`.note.gnu.build-id` = `cd37f339bd3d2c52eca0b8c985da8ed8ad6cdd62`；`.note.android.ident` 原始 description 给出 `api=21` / `ndk=r16b` / `build=4479499`——这是 NDK 工具链版本，不是 AIR SDK build。

### 得出什么

- **observed**：运行时版本可以确认到 **AIR 51.3**（UA 自报 + 多 token 一致）；`51.3.2.2` 是 APK 里唯一更细的版本 token。
- **unknown**：`51.3.2.2` 是否为官方 SDK build 号无法静态确证；AIR SDK 的编译时间/发布日期在二进制里没有独立字符串。这个残项能啃的到此为止，再往下需要外部 Adobe 版本表或在线比对，不属本机静态取证范围。

---

## 残项 4 — 签名证书身份字段

**想验证什么**：`inspect_apk_signature` 此前给出 cert SHA-256 `f8ae938f3077117812babbe849132c05be15ebe30de58e56e3f4e543bc3f8849`，用 detail=complete 读完整字段。

**用什么工具/命令**：`mcp__rea__inspect_apk_signature({path: ".../apk/WMTJ-Pro64-2.5.26.apk", detail: "complete"})` → Evidence `ev_26cb960218899753ff59fd7962d94365ec958a792ef857a0d53cd7d01b01562d`。**只陈述证书声明的字段内容，不判真伪**。

### 看到什么（observed，字段原文）

| 字段 | 内容 |
| --- | --- |
| 方案 | v1 present（签名文件 `META-INF/AIR.SF`、块 `META-INF/AIR.RSA`）+ v2 present；v3 / v3.1 absent；source_stamp absent；rotation absent；strongest=v2；self_consistent=true；schemes_agree_on_signer=true |
| subject | `C=CN` / `O=文墨天机软件` / `OU=文墨天机` / `CN=文墨天机` |
| issuer | 同 subject（`C=CN` / `O=文墨天机软件` / `OU=文墨天机` / `CN=文墨天机`） |
| serial_number | `2D34363238313437353A31343837643732363730313A2D38303030` |
| not_before | `2014-09-15T07:52:02.000Z` |
| not_after | `2039-09-16T07:52:02.000Z` |
| public_key_algorithm | rsa（public_key_bytes=294） |
| 摘要/签名算法 | 摘要 OID `2.16.840.1.101.3.4.2.1`（sha256）；签名 OID `1.2.840.113549.1.1.1` |
| v2 digests | sha256=`61866222c027446a4007aff3717938ce66ec119a0ab5019aa63b07253fff52f0`（matches_apk=true）；verity-sha256=`91f09aeb…`（matches_apk=null，未读 verity） |
| 证书 SHA-256 | `f8ae938f3077117812babbe849132c05be15ebe30de58e56e3f4e543bc3f8849` |

### 得出什么

- **observed**：证书声明的 subject 与 issuer 相同（自签名字段形态），主体是「文墨天机软件 / 文墨天机」，有效期 2014-09-15 至 2039-09-16，RSA 公钥，用 sha256 摘要。字段与包名 `air.com.ziwei001.zwmobilepro` 的发布方叙述一致。
- **边界**（Evidence 自带 limitations）：没有做任何密码学签名验证，证书链/吊销/真伪未评估，v1 entry coverage 未验证，v4 `.apk.idsig` 未读，4 字节未解释。`matches_apk=true` 只说明声明的摘要等于当前字节的摘要——任何人改了字节都能重算，这不等于签名有效。**本文不判真伪，只记录字段。**

---

## 残项 5 — ANE `com.myflashlab.air.extensions.dependency.overrideAir`

**想验证什么**：名字暗示「覆盖 AIR 依赖机制」。解包看它做什么、是否 hook 运行时、是否与排盘有关。

**用什么工具/命令**：`find` 定位 ANE → `unzip`/直接读 `catalog.xml`、`extension.xml`、`platform.xml`、styles → python3 zlib 解压 `library.swf`（CWS）→ `strings` 看 AS3 符号 → androguard 反编译 `classes2.dex` 中 `com.myflashlab.*` 类 → 全树 `grep` 业务 AS3 的调用点。路径：`.wmtj-re/extracted/assets/META-INF/AIR/extensions/com.myflashlab.air.extensions.dependency.overrideAir/`（`.wmtj-re/tmp/elfscan/` 下有同份副本）。

### 看到什么（observed）

**包结构**：`catalog.xml` 1538B、`META-INF/ANE/extension.xml` 1651B、`META-INF/ANE/Android-ARM64/platform.xml` 319B、两份 `library.swf` 各 1756B（SHA-256 相同 `0173bba7…f76845`，与 catalog 声明的 digest 一致）、styles 454B；extension.xml 声明 `nativeLibrary=classes.jar`，但包内没有落盘 jar（Java 类已并入 `classes2.dex`）。`file` 识别 library.swf 为 `Macromedia Flash data (compressed) version 36`（CWS）。

**声明文件**（observed）：

- `extension.xml`：`id=com.myflashlab.air.extensions.dependency.overrideAir`、`versionNumber=6.2.0`、copyright 2019 MyFlashLabs.com；Android-ARM64/ARM/x86 三平台的 initializer/finalizer 都是 `com.myflashlab.dependency.overrideAir.MyExtension`；iPhone-ARM 用 `libexOverrideNative.a`。
- `catalog.xml`：AS3 类 `com/myflashlab/air/extensions/dependency/OverrideAir`，依赖 `flash.desktop:NativeApplication`、`flash.events:InvokeEvent/StatusEvent`、`flash.external:ExtensionContext`、`flash.system:Capabilities`、`flash.utils:getDefinitionByName`。
- `platform.xml`：只声明 `packagedResources`——一个透明主题 styles（`Theme.Transparent`：windowIsTranslucent=true、背景透明、无标题、floating），像是为隐式 Activity 用的透明壳。

**library.swf 解压后的 AS3 侧**（observed）：符号含 `OverrideAir`、`VERSION 6.1.11`（注意与 extension.xml 的 `6.2.0` 不一致）、`initForInternalUse`、`applyToOverrides`、`applyToAneLab`、`enableDebugger`、`isSupported`、`executeOnANEs`、`checkOverride_`、`onOsEvent`、字符串 `"OverrideAir.os = "`、以及 `Capabilities.manufacturer/cpuArchitecture`、`createExtensionContext`、`status/addEventListener`、`dispatchEvent(TRACE)`、`dummyCall`。可见它读 OS/CPU 能力，创建 ExtensionContext，能被外部要求「应用到 overrides / 应用到 ANE Lab / 启用调试器」。

**Java 侧（classes2.dex）**（observed）：`com.myflashlab.dependency.overrideAir.*` 共 26 个类（`AirCommand`、`AirCommand$1`、`AirCommand$commands`、`BuildConfig`、`MainActivity`、`MyContext`、`MyExtension`、`R*`），另有 `com.myflashlab.Conversions`。反编译要点：

- `MyExtension.initialize()` 建 `MyContext`、置 `MYFLASHLAB_DEBUGGER=false`；`createContext()` 返回 `MyContext`。
- `MyContext.getFunctions()` 只注册一个 FRE 函数键 `"command"` → `new AirCommand`。
- `AirCommand.call()` 取字符串命令后 switch 分派：①读 manifest meta-data `com.myflashlabs.aneLab.id`，经 `decode()`（首尾交错重排 + Base64 URL_SAFE 解码 + UTF-8）得到 JSON 授权信息；②`addANE(id,version)` 把 ANE id/版本追加到数组；③`enableDebugger(boolean)` 开调试开关。
- `AirCommand.decrypteCipher(key,iv,cipher)` 用 AES/CBC/PKCS5Padding 解密（key/iv 截补到 32/16 字节，Base64 URL_SAFE），属授权/混淆数据的解开逻辑。
- `MyExtension.isAneRegistered()` 用包名去 `air.` 前缀、比对 `com.myflashlab.air.extensions.<id>` 与版本 JSON；`hasAnyDemoAne()` 判断有无 demo ANE 授权；`toTrace()` 在 debug 开关下 `Log.d` + `dispatchStatusEventAsync("TRACE", ...)`。
- `MainActivity` 只看到标准 `onCreate`，无业务动作。

**业务侧调用点**：全树 grep `.wmtj-re/as-src2`（反编译 AS3 源码）里 `overrideAir|myflashlab|applyToOverrides|executeOnANEs`，只命中 `com/myflashlabs/utils/worker/*` 与 `WenMoTianJiK9283K`/`WenMoTianJiK95AAK.as` 里的 fileChooser import——**业务 AS3 没有直接 import/调用 OverrideAir**（混淆后可能通过字符串/SWF 内部引用，静态未坐实）。

### 得出什么

- **observed**：这是 MyFlashLabs 的 **ANE 授权/依赖覆盖工具**，作用是登记与覆盖其他 ANE 的 id/版本、校验 ANE Lab 授权（manifest 里的加密 JSON）、按 OS/CPU 能力选择覆盖项、输出 TRACE 调试事件。`command` 是唯一的 FRE 入口。
- **是否 hook 运行时行为**：有限度 observed——它覆盖的是 **ANE 注册/授权校验层**（`isAneRegistered` / `addANE` / `executeOnANEs`），不改 AIR 内核、不动排盘数据、不碰 WebView。
- **与排盘的关系**：observed 未见任何历法/日期/星曜/排盘逻辑；业务 AS3 也没有直接调用点。判定**与排盘无关**，属于打包时带入的第三方基础设施。
- **unknown**：`library.swf` 里 `VERSION 6.1.11` 与 `extension.xml` 的 `6.2.0` 为何不一致、它在运行时是否真的被业务 SWF 通过混淆后的字符串触发，静态取证无法坐实。

---

## 仍存疑清单

1. **9 个短 init_array 入口的语义**：`0x29c1a0` / `0x29c1c0` / `0x29e318` / `0x2a2844` / `0x2a6e64` / `0x2a6e68` / `0x2a6e88` / `0x2a6eb0` / `0x2a6ed8` 在 0x80 字节反汇编窗口内无 `bl`，判不了具体做什么；只因身处运行时初始化密集区且无业务词，推为运行时代码（inferred），不硬猜。
2. **AIR 精确 SDK build 号 / 编译时间**：只到 `51.3.2.2` token，无法确认为官方 build；二进制里没有 AIR 自己的编译日期（OpenSSL 的 2022-10-05 是内嵌库时间，不能混用）。
3. **运行时 WebView 内核**：静态确认 APK 未打包引擎，但设备实际用 System WebView / Chrome / 厂商哪一个内核 unknown。
4. **OverrideAir 的最终触发链**：`library.swf` 与 `extension.xml` 版本号不一致（6.1.11 vs 6.2.0），业务 SWF 是否在运行时通过混淆字符串触发它，静态未坐实。
5. **证书真实性**：只读取了字段，没有做签名验证 / 证书链校验 / 吊销检查——这是取证边界，不是嫌疑结论。
6. **共性边界**：本机无反编译引擎，全程未出伪代码。要把上面任何一项从「静态推断」推到「动态确证」，需要 Frida / 真机调试或外部版本表，超出本次工具集。
