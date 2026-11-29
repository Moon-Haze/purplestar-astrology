# APK 逆向资料整理（过程/流程导向）

> 整理口径：优先从「做什么、按什么顺序、每阶段解决什么问题」的过程角度描述，尽量不堆代码细节。适合作为入门参考和复盘清单。

---

## 一、一句话说清这份资料覆盖的范围

1. **本仓已有的 APK 逆向成果**：针对 `apk/WMTJ-Pro64-2.5.26.apk`（Adobe AIR 打包的紫微斗数排盘 App）的静态逆向报告与工作副本。
2. **APK 逆向的通用工具链**：拆包、反编译、动态调试等各阶段常用工具及其定位。
3. **APK 逆向的标准流程**：从拿到 APK 到还原业务逻辑的完整过程，分阶段说明每阶段的目标与产出。

---

## 二、本仓已有的 APK 逆向资料（WMTJ 案例）

目标 APK：`apk/WMTJ-Pro64-2.5.26.apk`（MD5 `b3ab85d9f09987c5d90a367a08e89e4f`，Adobe AIR 打包，约 13 MB 的 `assets/App.swf` 承载真正的排盘业务）。

| 资料路径 | 说明 |
|---|---|
| `report.md` | 完整的逆向分析报告：排盘主流程、与本仓紫微斗数 skill 的口径差异对照、可配置排盘机器特征、未破解部分与局限。 |
| `.wmtj-re/` | 逆向工作副本（已 `.gitignore`，不入 git）。包含反编译出的 ActionScript 源码、字符串池产出、FFDec 工具、Python 辅助脚本等。 |
| `.wmtj-re/jwstr/`、`.wmtj-re/venv/` | JWSTR 解包产物、JS 历法引擎、解包脚本与 hint 图，以及装了 `apkInspector`、`androguard` 等工具的 Python 环境。原 `tmp/WMTJ_reverse/` 已并入 `.wmtj-re/`。 |

### 该案例的逆向过程回顾（过程视角）

1. **拆包**：把 APK 当 ZIP 解压，提取 `assets/App.swf`；`classes.dex` / `classes2.dex` 仅为 AIR 运行时壳，不含排盘业务。
2. **反编译**：用 FFDec 对 SWF 做反编译，得到约 980 个 ActionScript 源文件，归属于 49 个业务包；另有 4 个可读性较好的源文件。
3. **字符串池破解**：SWF 内置加密字符串池 `StrPoolData`（175941 字节）。补齐 zlib 头（`78 DA`）后解压得到约 302 KB 明文，再重放 `script_2.as` 中的 `readUTFBytes` 调用，还原出 5353 个唯一符号名与原始字符串的映射，从而看清类名、函数名、常量含义。
4. **定位核心类**：按关键字（紫微、命宫、身宫、五行局、安星、四化、大限、格局、纳音等）定位排盘主类、`WenMoTianJiK93C9K/WenMoTianJiK9367K.as`（约 7200 行）、数据表类、格局条文库、全局配置面板等。
5. **逐槽比对**：把 APK 中每个星曜 ID 的落宫调用与本仓亮度表逐行对齐，验证 ID / 亮度表行号 / 落宫层号三者同一，并找出 APK 落宫但本仓未收录的 9 个留白星。

> 早期记录的两处「未攻克」现已更正：`StrPoolData` 的 175941 字节是 302096 字节明文的压缩输入，已一次解压得到全文、无残留密文（见 `as3-config-binding.md` 第 4 章）；动态验证方面，路线 A（Node 直跑 JS 历法引擎，四柱/EoT/晚子时实测）已完成，见 `dynamic-verification-done.md`；整包 APK 的动态验证仍待会话外执行（系统 KVM 正常，但 DSH 会话隔离了 `/dev/kvm`，见 `dynamic-env-verification.md`、`route-b-emulator-verification.md`）。

---

## 三、APK 逆向的通用工具链（按流程阶段分类）

APK 逆向不是单一工具就能完成的，不同阶段需要不同工具配合。以下按「拆包 → 静态分析 → 动态调试 → 重打包」的流程阶段罗列常用工具及其定位：

### 1. 拆包与资源提取（APK → 可读资源）

| 工具 | 定位与作用 | 官方/主页 |
|---|---|---|
| **Apktool** | 反编译 APK 资源，将 `AndroidManifest.xml`、布局文件、图片等还原为近似原始形式；可反编译并重新打包（签名需另行处理）。适合查看应用的声明组件、权限、资源结构。 | [apktool.org](https://apktool.org/) · [GitHub](https://github.com/iBotPeaches/Apktool) · [安装指南](https://apktool.org/docs/install/) |
| **jadx / jadx-gui** | 将 `classes.dex` 反编译为可读的 Java 源码，支持全文搜索、类/方法跳转。适合快速浏览业务逻辑、定位关键类与函数。 | [skylot/jadx](https://github.com/skylot/jadx) · [jadxgui.com](https://jadxgui.com/) |
| **unzip / apk解压工具** | 最简单的拆包方式：把 APK 当 ZIP 解压，直接提取 `assets/`、`res/`、`lib/` 等原始资源。适合提取 SWF、图片、配置文件等非 dex 资产。 | 系统自带 / 任意 ZIP 工具 |

### 2. 静态代码分析（DEX/SMALI/Java → 业务逻辑）

| 工具 | 定位与作用 |
|---|---|
| **jadx-gui** | 图形界面，适合人工逐层阅读代码、搜索关键字、追踪调用链。 |
| **jadx (CLI)** | 命令行版，适合批量反编译、与脚本结合做自动化分析。 |
| **smali / baksmali** | 将 dex 转为 smali 汇编，或将 smali 重新组装为 dex。适合需要在汇编层面做精细修改、插桩的场景。 |
| **dex2jar + JD-GUI / CFR** | 旧路径：dex → jar → Java 字节码 → 可读代码。现代流程多直接用 jadx，此组合更多作为 fallback。 |

### 3. 动态调试与运行时观察（在设备/模拟器上运行并观察）

| 工具 | 定位与作用 |
|---|---|
| **Frida** | 基于 JavaScript 的动态代码插桩与运行时检查工具。可 hook 函数、修改返回值、监控参数、绕过签名/根检测等。需设备 root 或配合 frida-server。 |
| **Objection** | 基于 Frida 的命令行工具，封装了常见的 hook、绕过 SSL pinning、导出共享偏好、查看数据库等操作，降低 Frida 使用门槛。 |
| **Android Studio + LLDB / adb** | 官方调试链路，适合有源码或可调试构建包时的断点调试。对加固/混淆的发布包效果有限。 |
| **Xposed / LSPosed** | 模块化框架，适合在系统级做行为拦截与修改，常用于绕过各种客户端限制。 |

### 4. 网络与文件系统观察（辅助定位数据流向）

| 工具 | 定位与作用 |
|---|---|
| **adb** | Android 谋桥，用于安装/卸载应用、推拉文件、查看日志（logcat）、执行设备端命令。 |
| **Wireshark / Fiddler / Charles** | 抓取应用的网络流量，分析接口协议、加密方式、与后端的交互。 |
| **MT管理器 / RE文件管理器** | 设备端文件管理与简单反编辑工具，适合在手机上直接查看应用数据目录、共享偏好、数据库等。 |

---

## 四、APK 逆向的标准流程（过程视角）

把一次完整的 APK 逆向看作一个流水线，输入是一份 APK 文件，输出是对其业务逻辑、资源结构、数据交互的还原文档。按阶段拆解如下：

### 第 0 阶段：准备与定目标

- 确定逆向目标（想看什么：某功能的算法、某接口的加密逻辑、某资源的内容、是否存在敏感信息等）。
- 准备环境：PC 端安装 Apktool、jadx、Frida 等；设备端准备 root 手机或模拟器，安装 Frida Server（如需动态调试）。
- 获取目标 APK（从应用市场、官网或从已安装设备导出）。

### 第 1 阶段：拆包与资源清点（静态，表层）

1. **解压 APK**：把 APK 当 ZIP 解压，列出 `AndroidManifest.xml`、`classes.dex`（或 `classesN.dex`）、`assets/`、`res/`、`lib/`、`resources.arsc`、`META-INF/` 等。
2. **查看清单文件**：用 Apktool 反编译 `AndroidManifest.xml`，查看声明的 Activity、Service、权限、接收者，初步了解应用的组件边界和敏感权限。
3. **提取资产**：从 `assets/` 提取配置文件、加密密钥、SWF/HTML/JS 等嵌入资产；从 `res/` 提取图片、布局、字符串等；从 `lib/` 提取 so 库（如需后续反汇编）。
4. **产出**：资源清单、组件列表、可疑敏感文件初步定位。

### 第 2 阶段：代码反编译与静态分析（静态，业务层）

1. **dex → Java 源码**：用 jadx 反编译 `classes.dex`，得到可读的 Java 代码结构。
2. **关键字定位**：在反编译代码中搜索与目标相关的关键字（如函数名、字符串常量、API 调用、URL、类名），定位承载核心业务的类与方法。
3. **追踪调用链**：从入口点（如主 Activity、BroadcastReceiver）出发，沿着方法调用关系逐层向下，还原业务流水线。
4. **识别加密/混淆**：留意字符串加密、类名混淆、反调试检查、签名校验等保护手段，标记需要后续动态破解的位置。
5. **产出**：核心类与方法列表、业务流水线草图、加密/保护点标记。

### 第 3 阶段：动态验证与运行时观察（动态，深层）

> 此阶段需设备/模拟器，若环境受限（如本仓 WMTJ 案例中无 `/dev/kvm`、Frida spawn 崩溃（旧表述，实测更正见 dynamic-env-verification.md）），可跳过，全部依靠静态分析，但结论需标注「未经动态验证」。

1. **安装并运行**：将 APK 安装到 root 设备或模拟器，启动应用，观察界面行为。
2. **挂载 Frida**：在设备上运行 frida-server，PC 端用 Frida 脚本 hook 目标函数，观察参数、返回值、内存状态。
3. **绕过保护**：如遇到签名校验、根检测、SSL pinning，用 Frida/Objection 做运行时绕过，使应用在受控环境下正常运行。
4. **抓包分析**：配合 Wireshark/Fiddler 观察应用与后端的网络交互，分析接口参数与加密方式。
5. **产出**：运行时变量值、接口协议还原、保护机制绕过记录。

### 第 4 阶段：结果整合与文档输出

1. **把静态与动态发现交叉验证**：静态反编译猜测的逻辑，用动态调试的实际值印证；矛盾点重新审视。
2. **输出逆向报告**：包括目标信息、逆向方法、核心流程还原、关键算法/逻辑描述、与参照系的差异对照、未破解部分与局限、建议后续步骤。
3. **产出**：逆向分析报告文档、还原的伪代码/流程图、工具配置与脚本备份。

---

## 五、本地 WMTJ 案例与通用流程的对照

| 通用流程阶段 | WMTJ 案例实际做法 | 状态 |
|---|---|---|
| 第 0 阶段 准备与定目标 | 目标明确：还原紫微斗数排盘逻辑，参照本仓 skill 口径 | 已完成 |
| 第 1 阶段 拆包与资源清点 | 把 APK 当 ZIP 解压，提取 `assets/App.swf`；`classes.dex` 仅为 AIR 壳 | 已完成 |
| 第 2 阶段 代码反编译与静态分析 | 用 FFDec 反编译 SWF 得约 980 个 AS 文件；破解字符串池 `StrPoolData`，还原 5353 个符号名；定位排盘主类与数据表类；逐槽比对星落宫 | 已完成（静态） |
| 第 3 阶段 动态验证与运行时观察 | 因环境限制（无 `/dev/kvm`、家目录只读、Frida spawn 崩溃（旧表述，实测更正见 dynamic-env-verification.md））未能实施 | 未完成，结论标注「未经动态验证」 |
| 第 4 阶段 结果整合与文档输出 | 已产出 `report.md`，包含排盘流水线、口径差异对照、可配置特征、未破解部分 | 已完成 |

---

## 六、参考链接与延伸阅读

- [Apktool 官网](https://apktool.org/) — APK 反编译与资源还原工具
- [Apktool GitHub](https://github.com/iBotPeaches/Apktool) — 源码与问题追踪
- [Apktool 安装指南](https://apktool.org/docs/install/) — 各平台安装方式
- [JADX GitHub](https://github.com/skylot/jadx) — DEX 反编译为 Java 源码
- [JADX GUI 下载页](https://jadxgui.com/) — 图形化反编译界面
- [Android 开发者官网](https://developer.android.google.cn/?hl=zh-cn) — Android 平台与开发者工具文档
- 本仓 `report.md` — WMTJ APK 的详细逆向分析报告（过程视角，可直接参考）

---

> 提示：APK 逆向涉及软件著作权与用户隐私，请仅在自己有权分析的应用、或为安全研究、学习交流等合法场景下进行，遵守当地法律法规与应用许可协议。
