# 文墨天机专业版 2.5.26 — native 层深入逆向分析

> 一句话结论：native 层是 Adobe AIR 运行时本体加四个第三方 SDK 库，没有任何紫微/历法/排盘业务代码；排盘逻辑住在 `assets/App.swf` 的 AS3 与内嵌 WebView 的 JS 内核里，**不值得反编译 native**。本文只做静态取证，未安装 Ghidra/Hopper/IDA，也未跑 Frida。

分析对象：`apk/WMTJ-Pro64-2.5.26.apk`（仓库根相对路径；包名 `air.com.ziwei001.zwmobilepro`，SHA-256 `b087ab577004c2555c654eb6b7c0789571baa7dedc8bda96af1b3900401579b6`，39188674B）。所有中间产物都在工作区内的 `.wmtj-re/`，解包目录 `.wmtj-re/extracted/`。涉及 AS3 源码行号时以 `.wmtj-re/as-src2/scripts/`（7221 行副本）为准，详见 [path-convention.md](path-convention.md)。

标注口径：**observed**＝工具实测直接读到；**inferred**＝由 observed 证据推断；**unknown**＝本次工具集无法判定。Evidence ID 均来自本机 REA（rea-agents 6.10.1），shell 结论给「命令 + 输出摘要」。

---

## A. libCore.so 的 AIR 版本与工具链

**想验证什么**：这个 21MB 的大库到底是 AIR 运行时还是历法库？它是什么版本、用什么编译的？里面有没有 WebView/浏览器引擎？

**用什么工具/命令**：

- `binary_session({})` 先看本机有哪些可用引擎。
- `strings .wmtj-re/extracted/lib/arm64-v8a/libCore.so | grep -i` 找版本串、工具链串、浏览器痕迹。
- `readelf -Ws ... | grep -oE 'Java_[A-Za-z0-9_]+'` 统计 JNI 导出分包。
- `inspect_elf_notes` 读 `.note.android.ident`；`readelf -d ... | grep NEEDED` 看动态依赖。

**看到什么**：

- **版本**：observed —— strings 里有 4 处自报 UA `Mozilla/5.0 (Android; U; en) AppleWebKit/533.19.4 (KHTML, like Gecko) AdobeAIR/51.3`；另有版本 token `51.3.2.2` / `51.3.2` / `51.0` / `51.1` / `51.2`。可确认运行时 **AIR 51.3**（UA 自报，observed）；精确到 SDK build 号 unknown。
- **工具链**：observed —— ELF notes（Evidence `ev_24541a83b2823ceac248550a823968c6c249f9eafa610127557299ba1b20e2e9`）给出 `android_api=21`、`ndk_version=r16b`、`ndk_build_number=4479499`；strings 命中 `Android clang version 5.0.300080 (based on LLVM 5.0.300080)`。编译时间线 unknown（无 build date 字符串）。
- **AIR 能力分包**：observed —— 135 个 `Java_` 导出按前缀分组：`Java_com_adobe_air_AIRWindowSurfaceView`(30)、`_fre_FREObject`(13)、`_fre_FREBitmapData`(10)、`_fre_FREContext`(9)、`_air_Entrypoints`(8)、`_air_AndroidWebView`(7)、`_air_AndroidActivityWrapper`(7)、`_air_AndroidStageText`(6)、`_fre_FREByteArray`(5)、`_air_AndroidInputConnection`(5)、`_air_FREArray`(4)、`_air_customHandler`(4)、`_air_AIRStage3DSurfaceView`(4)、`_air_CameraUI`(3)、`_air_AndroidCamera`(3)、`_flashruntime_air`(2)、`_air_OrientationManager`(2)、`_air_location`(2)、`_air_AndroidMediaManager`(2)、`_air_AndroidInputManager`(2)、以及各 1 个的 `_flashruntime_shared`/`_air_utils`/`_air_telephony`/`_air_gestures`/`_air_AndroidNetworkDetector`。全是窗口、FRE 扩展 API、运行时入口、StageText、Stage3D、相机、定位、媒体、手势、网络检测等 **AIR 平台层**，无一个业务符号。动态依赖 8 个（observed）：`libz` / `libGLESv2` / `libEGL` / `libdl` / `libc` / `libm` / `liblog` / `libjnigraphics`——典型的图形运行时依赖，不是历法计算库该有的样子。
- **WebView/浏览器痕迹**：observed —— 有完整的 StageWebView JNI 桥接（`Java_com_adobe_air_AndroidWebView_dispatchFocusIn/Out/LoadComplete/LoadError/LocationChange/LocationChanging/WebMessage`、`isStageWebViewInFocus`、`com.adobe.air.AndroidWebView`、`flash.media:StageWebViewImpl`、`WEBVIEW_DRAW_COMPLETE`）与 WebKit UA；`strings | grep -ic` 计数：StageWebView 16、WebView 32、webkit 6、browser 29。但 `GL_CHROMIUM_renderbuffer_format_BGRA8888` 之类只是 OpenGL 扩展名字符串，不是内嵌 chromium 的证据。

**得出什么**：libCore 是 **AIR 51.3 运行时本体**（observed，UA 自报 + 全套 `Java_com_adobe_air_*`/`Java_com_adobe_fre_*` 导出）。存在 StageWebView 桥接层，但 Android 上 StageWebView 一贯委托系统 WebView（inferred）；**是否内嵌了完整浏览器引擎 unknown**（无独立 chromium 动态库或资源佐证，而 `DT_NEEDED` 里也没有）。无论如何，这里没有紫微业务代码——排盘不在这层。

---

## B. native 缓解与完整性

**想验证什么**：这个库开了哪些编译期防护？有没有可用于定位的调试信息？

**用什么工具/命令**：`inspect_binary_hardening`（Evidence `ev_c3ae8182dde13e0f04e019e81a4bea7caa70e24140020d1b30aaf642caa336a3`）+ `inspect_elf_notes`（Evidence `ev_24541a83b2823ceac248550a823968c6c249f9eafa610127557299ba1b20e2e9`）。均 observed。

**看到什么 / 结论表**：

| 检查项 | 结果 | 依据（observed） |
| --- | --- | --- |
| PIE | not_applicable | `ET_DYN` 且无 `PT_INTERP`/`DF_1_PIE`，是共享库而非 PIE 可执行 |
| NX | enabled | `PT_GNU_STACK` 无 `PF_X` |
| RELRO | disabled | `PT_GNU_RELRO` 缺失 |
| stack protector | enabled | 存在未定义符号 `__stack_chk_fail` |
| FORTIFY | unknown | 动态符号表无 fortify 符号；stripped 库可省略导入，不代表没用 |
| CET IBT/SHSTK | not_applicable | 属其他架构的 note |
| AArch64 BTI/PAC | disabled | GNU property note 缺失，属 opt-in |
| RPATH / RUNPATH | disabled | 两者均缺 |
| stripped | enabled | 有 section headers 但无 `SHT_SYMTAB` |
| GNU build-id | `cd37f339bd3d2c52eca0b8c985da8ed8ad6cdd62` | `.note.gnu.build-id`，20B |
| Android API level | 21 | `.note.android.ident` |
| NDK | r16b (build 4479499) | `.note.android.ident` |

**得出什么**：AIR 51.3 的官方发布库形态——arm64、NX + 栈保护开启、无 RELRO、已 strip、无 rpath/runpath。这些是身份/形态特征，**与是否被篡改无关，也无业务含义**。注意工具的限制说明：缺失某个符号不能证明防护不存在，存在也不能证明全部代码都用了它。

---

## C. 函数级视图

**想验证什么**：stripped 库还有多少函数信息可用？有没有构造器暴露运行时初始化线索？本机反编译引擎能不能用？

**用什么工具/命令**：

- `binary_session({})` 探针：observed —— analysis_provider_candidates 全不可用：**ghidra** `not_configured`（需 `GHIDRA_INSTALL_DIR`）、**hopper** `executable_missing`（`/opt/hopper/bin/Hopper` 缺失）、**ida** `not_configured`、kuna `not_configured`。因此**出不了伪代码**（unknown，非库本身问题）。
- `inspect_elf_unwind_ranges`（Evidence `ev_ab95e7d5b50e2d3b0fea7058de8ebb3dae265778429cc5078135f15cc658441f`）。首次调用 `limit=10` 触发资源错误：`ELF unwind FDE count exceeds the selected max_ranges budget of 8192`，按提示把 `max_ranges=65536` 后成功。
- `inspect_native_initializers`（Evidence `ev_4f455ec2b879fb40798d3a1a733fea3ef9a4b362db174a79260d1acf4f62dd54`）。

**看到什么**：

- `.eh_frame` 存在（offset 17948808，1780384B），`.eh_frame_hdr` 存在，`fde_count=49695`，与表项数一致（agreement=agree）；`.debug_frame` 缺失。覆盖统计：带符号名的 FDE 仅 **1493**，不带符号名 **48202**（约 97% 无符号）——stripped 后 `.eh_frame` 只能给出代码范围，绝大部分无法命名。
- `inspect_native_initializers`：共 **29 个** `init_array` 槽（全部 `DT_INIT_ARRAY`），值都落在 `.text`（如 slot `0x13d0f58` → value `0x29bde8`），解析方式 relative_addend，**symbol 全为 null**（stripped 无法命名）。

**得出什么**：函数级视图基本不可用。observed 的是「有 49695 个函数范围、29 个初始化入口，但约 97% 无符号名」；这 29 个构造器做了什么 **unknown**（无反编译引擎、无符号）。它们极可能是 AIR 运行时的静态初始化（native 桥、全局表构造），但从现有证据无法证实也无业务关联，不值得深挖。教训：`inspect_elf_unwind_ranges` 对大库必须显式抬高 `max_ranges`（默认 8192 不够）。

---

## D. 另外 4 个 so 逐个 triage

**想验证什么**：这四个小库有没有可能藏着排盘/历法业务代码？把「可能是另一个 so」这条路彻底封死。

**用什么工具/命令**：对每个库跑 `file`、`sha256sum`、`readelf -Ws ... | grep -oE 'Java_[A-Za-z0-9_]+' | sort | uniq -c`、`strings ... | grep -iE 'ziwei|lunar|calendar|jieqi|ganzhi|doushu|umeng|iconv|zbar|rootbeer'`。目录：`.wmtj-re/extracted/lib/arm64-v8a/`。

**看到什么（逐库）**：

- **libysshared.so** — 334376B，SHA-256 `c808e1895a5f62573b902c9039aff1a8c66f24d323d6a75255890197e1ba63e1`，aarch64，BuildID `156b1b724b047e834a9d3b5e1543743ba892ee46`，Android 21 / NDK r16，not stripped。动态 FUNC 59 个，未见标准 `Java_` 前缀导出；产品串未直接命中。角色判定：友盟统计（依据前置结论 + 体积与形态）。
- **libiconv.so** — 939480B，SHA-256 `3b520d38c7f12353097e9238d4380838d79c5653b396165a42dec1b56f03a894`，aarch64，stripped。FUNC 34 个，无 `Java_` 分组；strings 命中 `libiconv_open` / `libiconv` / `libiconv_close` / `libiconv_open_into` / `libiconvctl` / `libiconvlist` / `iconv_canonicalize`。角色判定：字符编码转换库。
- **libzbarjni.so** — 181800B，SHA-256 `520910c8469bfcbb676cd831fdb2104773e5eb0a79195ae1da50eaed7bafac8f`，aarch64，stripped。FUNC 231 个；`Java_` 分组 `Java_net_sourceforge_zbar_Image`(20) / `_Symbol`(15) / `_ImageScanner`(8) / `_SymbolSet`(4)，strings 大量 `zbar_*`。角色判定：zbar 二维码解码，配合 `com.distriqt.Scanner` ANE 的 `zbar.jar`。
- **libtool-checker.so** — 54736B，SHA-256 `ada2d11a6474e4dafd2e7ff2ab34e55e67e66781c18dd62fe3358fa3b8b40e76`，aarch64，BuildID `a15bd91c4cc763f1ba0194554cb9a70939d3bac0`，Android 21 / NDK r17，with debug_info / not stripped。FUNC 27 个；`Java_com_scottyab_rootbeer_RootBeerNative` 4 个（`checkForRoot` / `setLogDebugMessages`），strings 有 `RootBeer`、`/home/mat/workspace/rootbeer/rootbeerlib/src/main/jni/toolChecker.cpp`。角色判定：rootbeer Root 检测，配合 `com.distriqt.RootChecker` ANE。

**得出什么**：四个库全部是第三方 SDK 的 JNI 层（友盟 / iconv / zbar / rootbeer），与 ANE 扩展一一对应；对 `ziwei|lunar|calendar|jieqi|ganzhi|doushu` 全部零命中（observed）。**没有一个是历法或排盘库**，「业务藏在另一个 so」这条路封死。

---

## E. 是否还有其他 native 载体

**想验证什么**：除了 `lib/arm64-v8a/`，APK 里有没有隐藏的 so、ANE 原生二进制、或以别的文件名伪装的 ELF？

**用什么工具/命令**：

- `unzip -qq apk/WMTJ-Pro64-2.5.26.apk -d .wmtj-re/tmp/elfscan` 全量解包（共 2417 个文件 / 61079031B）。
- `unzip -l ... | grep -oE 'lib/[a-zA-Z0-9_-]+/' | sort -u` 看 ABI 目录。
- python3 遍历所有解包文件读前 4 字节是否等于 `b'\x7fELF'`（用 python 而非 shell 命令替换，避免 NUL 字节告警与漏判）。
- 枚举 `unzip -l` 中 `.so`/`.dex`/`.bin`/`.aar` 条目。

**看到什么**：

- ABI 目录**只有一个**：`lib/arm64-v8a/`（observed），没有 armeabi-v7a/x86 等。
- 全 APK 的 ELF 魔数扫描**只命中 5 个**文件，正是 `lib/arm64-v8a/` 下那 5 个 so（observed）。
- 全 APK 的 `.so`/`.dex`/`.bin`/`.aar` 条目共 7 个：`classes.dex`、`classes2.dex` + 上述 5 个 so（observed）。
- `assets/META-INF/AIR/extensions/` 下有 24 个 ANE（androidx.appcompat/browser/core/emoji2/multidex/vectordrawable、com.distriqt.{Application,Core,Dialog,ForceTouch,InAppBilling,LocalAuth,NetworkInfo,RestartApp,RootChecker,Scanner,Share,Vibration,playservices.Base,playservices.Drive}、com.freshplanet.ane.AirCapabilities、com.google.android.play、com.myflashlab.air.extensions.dependency.overrideAir、com.myflashlab.air.extensions.fileBrowser）。其内容都是 `library.swf` + `extension.xml` + `catalog.xml` + `platform.xml` + `*.jar` + res 资源（如 `play-services-drive-17.0.0.jar`、`zbar.jar`、`emoji2-*.jar`、`Toasty-1.2.5.jar`），**无独立 .so / ELF**（observed）。AIR 的 ANE 原生端本来就打进主 so 或走 Java，这里也一样。

**得出什么**：native 载体已穷尽，仅 5 个 so；没有隐藏 ABI、没有 ANE 原生二进制、没有伪装 ELF（observed）。不存在「第 6 个库」承载业务的可能性。

---

## F. APK 签名/证书

**想验证什么**：谁签的、用的什么方案、签名结构自洽吗？（身份与完整性，不是真伪判定）

**用什么工具/命令**：`inspect_apk_signature`（detail=summary），父 Evidence `ev_26cb960218899753ff59fd7962d94365ec958a792ef857a0d53cd7d01b01562d`，视图 `ev_157526a40c459a1aa72236c80608d32793bbab7949c95fb3e9f19538be5baa8b`。

**看到什么（observed）**：

- 签名方案：**v1 present（1 signer）+ v2 present（1 signer）**；v3 / v3.1 均 absent；最强方案 v2；无 source stamp、无 rotation lineage。
- v1 与 v2 两个 signer 的证书 SHA-256 **相同**：`f8ae938f3077117812babbe849132c05be15ebe30de58e56e3f4e543bc3f8849`。
- 自洽性：`schemes_agree_on_signer=true`、`v1_signers_match_block_signers=true`、`self_consistent=true`、`v1_only=false`。未解释字节 4B。

**得出什么**：APK 用同一张证书做了 v1+v2 签名，结构自洽（observed）。**措辞务必准确**：工具明确声明未做签名密码学验证，`matches_apk` / `self_consistent` 只表示声明的内容摘要等于当前字节摘要——任何人改字节后都能重算摘要写回；证书链、吊销、真实性、v1 entry coverage、v4 `.apk.idsig`/verity 均未纳入。所以这是「签名结构与字节自洽」的证据，**不是开发者身份真伪的证明**（unknown 部分如实保留）。

---

## G. DEX 壳与启动链

**想验证什么**：AppEntry 怎么把 AIR 拉起来？有没有自定义 Application 或带紫微业务暗示的 Java 组件？

**用什么工具/命令**：

- `inspect_android_package`（summary）尝试 → **工具不可用**（provider_unavailable：JADX MCP JAR 缺失，需 0.7.1、SHA-256 `6e5eacf500b64292bfb73c49797c1958f6ee44646e43e868039ae7feb573ff75`，设 `REA_JADX_MCP_JAR`）；`decode_android_resources` / `inspect_android_class` 等同理。如实记录，改用 shell 兜底。
- python3 + androguard 4.1.4（导入路径 `androguard.core.apk.APK` / `androguard.core.dex.DEX`，非旧版 `androguard.core.bytecodes.dvm`）直接解 manifest 与 DEX 类表。

**看到什么**：

- **manifest**（observed）：`package=air.com.ziwei001.zwmobilepro`，`versionName=2.5.26`，`versionCode=2005026`，`minSdk=19`，`targetSdk=29`，`maxSdk` 无；应用名「文墨天机」；主 Activity `air.com.ziwei001.zwmobilepro.AppEntry`。
- **application 标签**：`android:name="androidx.multidex.MultiDexApplication"` —— **不是自定义 Application**（observed）；`allowBackup=false`、`hardwareAccelerated=true`、`usesCleartextTraffic=true`、`requestLegacyExternalStorage=true`、`appComponentFactory=androidx.core.app.CoreComponentFactory`。
- **组件**：10 个 activity（`AppEntry` + 9 个来自 com.distriqt.* / com.doitflash.fileBrowser 的 ANE 辅助 Activity）；services 空；2 个 receiver（application startup / alarm）、2 个 provider（`com.adobe.air.CameraUIProvider`、share 的 `ShareFileProvider`）——全是 AIR/ANE 平台组件，无紫微业务组件。
- **权限 15 个**：BILLING、WAKE_LOCK、READ/WRITE_EXTERNAL_STORAGE、USE_FINGERPRINT、ACCESS_NETWORK_STATE、VIBRATE、DISABLE_KEYGUARD、COARSE/FINE_LOCATION、FOREGROUND_SERVICE、RECEIVE_BOOT_COMPLETED、WRITE_SETTINGS、INTERNET、ACCESS_WIFI_STATE——全是平台/ANE 能力，无业务暗示。
- **DEX 类表**：`classes.dex` 5893 类、`classes2.dex` 2336 类。业务包 `air.com.ziwei001.zwmobilepro` 下只有 `AppEntry`（含 `$1/$2/$3`）、`GetVersionCode`、`R` 系列，全是 AIR 壳生成类；`com.adobe.air.*` 有 `AdobeAIR`、`AdobeAIRMainActivity`、`AdobeAIRWebView`、`GamePreviewAppEntry` 等 AIR 启动类。

**得出什么**：启动链是标准 AIR 壳：Android 系统起 `AppEntry` → AIR 运行时（`com.adobe.air.*`，由 libCore.so 支撑）→ 加载 `assets/App.swf` 的 AS3 业务。没有自定义 Application、没有紫微业务 Java 组件/权限，DEX 层也没有排盘代码（observed）。结合前置结论「AS3 全树对 `createExtensionContext`/`NativeProcess`/`System.loadLibrary` 零命中」，Java 层与 native 层都不承载业务。

---

## 汇总表：库 → 层 → 证据

| 库/载体 | 所在层 | 角色判定 | 关键证据（observed） |
| --- | --- | --- | --- |
| `libCore.so` (21MB, f4cd971c…) | Adobe AIR 运行时 | 平台层，无业务 | AIR 51.3 UA；135 个 `Java_com_adobe_air_*`/`_fre_*` 导出；NDK r16b/API21；DT_NEEDED 仅图形/系统库 |
| `libysshared.so` (334KB, c808e189…) | 友盟统计 SDK JNI | 第三方 SDK | Android 21/NDK r16，not stripped，59 FUNC，无业务词命中 |
| `libiconv.so` (939KB, 3b520d38…) | 字符编码库 | 系统/工具层 | `libiconv_open/close/ctl/list` 等符号，无业务词命中 |
| `libzbarjni.so` (182KB, 520910c8…) | zbar 二维码 JNI | 第三方 SDK（Scanner ANE） | `Java_net_sourceforge_zbar_*`、`zbar_*` 串 |
| `libtool-checker.so` (55KB, ada2d11a…) | rootbeer 检测 JNI | 第三方 SDK（RootChecker ANE） | `Java_com_scottyab_rootbeer_RootBeerNative`、toolChecker.cpp 路径 |
| `classes.dex` / `classes2.dex` | Java 壳层 | AIR 启动 + ANE 胶水 | 业务包下仅 AppEntry/GetVersionCode/R；多为 `com.adobe.air.*` 与 `com.distriqt.*` |
| `assets/App.swf` | AS3 业务层 | **排盘业务真正所在** | 前置结论：已反编译到 `.wmtj-re/as-src2/scripts/` |
| 内嵌 WebView JS（JWSTR_* → LZMA） | JS 历法内核 | **历法计算真正所在** | 前置结论：205KB JS 引擎，见 `report.md` 2.2 |

---

## H. 最终判断

**native 层对「排盘逻辑」还有未挖的价值吗？——没有（就现有证据链而言）。**

论证链（全部 observed，除标注处）：

1. `libCore.so` 是 AIR 51.3 官方运行时，导出全是 Adobe 平台 API，业务符号零命中（A 节）。
2. 另外 4 个 so 各有明确第三方身份，与 ANE 一一对应，业务词零命中（D 节）。
3. 全 APK 只有 5 个 ELF，无隐藏 ABI / 无 ANE 原生二进制（E 节）。
4. DEX 层是 AIR 壳，无业务组件/权限/类（G 节）。
5. 排盘与历法已在前置工作中定位到 `App.swf` 的 AS3 与内嵌 WebView 的 JS 内核；AS3 对 native 桥接零命中（前置结论）。

由 1–5 派生的 **inferred** 判断：native 层只是承载 AS3/JS 运行的舞台，把反编译精力投进去（装 Ghidra、逆 49695 个 FDE、啃 29 个无符号构造器）预期收益接近零；排盘口径的进一步考证应回到 AS3 源码与本仓 `scripts/` 内核的对照上。

严格说仍有 **unknown**：libCore 的 29 个 init_array 构造器做了什么、StageWebView 是否捆绑了定制浏览器组件，因本机无反编译引擎无法定论；但两者都没有任何指向「紫微业务」的证据，属于「技术上可挖但无业务价值」的残项，不构成继续投入的理由。

---

## 未被覆盖 / 未知清单

- **无反编译引擎**：ghidra（未配 `GHIDRA_INSTALL_DIR`）、hopper（`/opt/hopper/bin/Hopper` 缺失）、ida/kuna（未配）全不可用，故无伪代码、无函数命名；libCore 的 48202 个无符号 FDE 与 29 个 init_array 构造器内容 unknown。
- **libysshared.so 角色**： observed 数据只有「59 个 FUNC、无标准 `Java_` 分组、无业务词命中」；「友盟统计」来自前置结论与形态判断，本次未找到如 `umeng`/`mobclick` 的直接字符串佐证（inferred）。
- **AIR 精确 SDK build 号 / 编译时间**：unknown（只有 UA 自报 51.3 与版本 token，无 build date）。
- **StageWebView 是否内嵌定制浏览器组件**：unknown（有 JNI 桥接与 WebKit UA，但无 chromium 库/资源佐证；`GL_CHROMIUM_*` 仅是 GL 扩展名字符串）。
- **签名真实性**：未做密码学验证、未读 v4 `.apk.idsig`/verity、v1 entry coverage unknown；本文只陈述「结构自洽」，不判真伪。
- **`inspect_android_package` 不可用**：因 JADX MCP JAR 缺失；G 节改用 androguard 4.1.4 静态解码完成，结论等价但工具路径不同。
- **未触碰**：`report.md` / `index.md` / `data-completion-2026-11-29.md` 等其他文档均未修改；AS3 与 JS 内核的进一步分析不在本文范围。
