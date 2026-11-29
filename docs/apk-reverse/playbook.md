# APK 逆向实操指南（可落地检查表）

> 使用口径：过程优先，每一步都有明确的「输入 → 动作 → 输出」。可作为新项目的起手模板，也可对照 WMTJ 案例自查哪些阶段已做、哪些尚缺。

---

## 一、使用前提

- 仅在**自己有权分析的应用**、或为**安全研究 / 学习交流**等合法场景下使用。
- 遵守当地法律法规与应用许可协议。
- 本文档不提供任何绕过付费墙、破解 VIP、去除广告等侵权用途的具体脚本。

---

## 二、第 0 阶段：环境准备（做一次，复用多次）

| 检查项 | 动作 | 预期输出 | 校验方式 |
|---|---|---|---|
| Java 运行时 | 安装 JDK 11+（Apktool/jadx 依赖） | `java -version` 可用 | 终端输出版本号 |
| Android SDK / 平台工具 | 安装 `adb`、`aapt` 等 | `adb --version` 可用 | `adb devices` 列出设备 |
| Apktool | 下载 `apktool.jar` + 平台 wrapper | `apktool --version` 可用 | 终端输出版本号 |
| jadx / jadx-gui | 下载 release 包并解压 | `jadx --version` 或启动 GUI | 能打开并反编译一个示例 APK |
| Frida 工具链 | PC 端 `pip install frida-tools`；设备端对应版本 frida-server | `frida --version` 可用 | PC 与设备版本一致 |
| 根/模拟器设备 | 一台 root 安卓手机或夜神/逍遥等模拟器 | `adb root` 成功 | `adb shell id` 返回 `uid=0(root)` |
| 抓包工具（可选） | Fiddler / Charles / Wireshark | 能抓到设备流量 | 浏览器访问 https 正常抓包 |
| 工作目录 | 建立 `reverse/<app名>/` 子目录，分 `extracted/` `jadx/` `apktool/` `scripts/` `report/` | 目录结构就绪 | `ls reverse/<app名>/` |

> 若无实体 root 设备，可先用模拟器；多数模拟器默认带 root，可直接 `adb root`。

---

## 三、第 1 阶段：拆包与资源清点（静态，表层）

输入：一份 `.apk` 文件。

### 1.1 直接解压（当 ZIP 处理）

```bash
mkdir -p reverse/<app名>/extracted
cd reverse/<app名>/extracted
unzip -o /path/to/target.apk
```

- 输出：`AndroidManifest.xml`、`classes.dex`（或 `classesN.dex`）、`assets/`、`res/`、`lib/`、`resources.arsc`、`META-INF/` 等。
- 产出：资源清单文件 `extracted/filelist.txt`（可用 `find . -type f > filelist.txt` 生成）。

### 1.2 Apktool 反编译资源

```bash
apktool d -f -o reverse/<app名>/apktool /path/to/target.apk
```

- 重点查看：`apktool/AndroidManifest.xml`（声明的 Activity、Service、权限、接收者）、`apktool/res/values/strings.xml`（字符串常量，常含接口地址、密钥提示）、`apktool/res/layout/`（界面布局）。
- 产出：组件清单、敏感权限列表、可疑字符串初步定位。

### 1.3 资产提取重点

| 目录 | 常见内容 | 逆向价值 |
|---|---|---|
| `assets/` | 配置文件、加密密钥、SWF/HTML/JS、数据库文件 | 直接包含业务逻辑或敏感信息 |
| `res/raw/` | 原始资源文件（JSON、配置、证书） | 可能含硬编码密钥或接口 |
| `lib/` | `.so` 原生库 | 需 IDA/Ghidra 反汇编，适合分析加解密算法 |
| `res/values/` | `strings.xml`、`colors.xml`、`dimens.xml` | 字符串常量、UI 文本 |

---

## 四、第 2 阶段：代码反编译与静态分析（静态，业务层）

输入：第 1 阶段产出的 `classes.dex`。

### 2.1 jadx 反编译

```bash
# CLI 版（适合脚本化）
jadx -d reverse/<app名>/jadx /path/to/target.apk

# GUI 版（适合人工阅读）
./jadx-gui /path/to/target.apk
```

- 输出：`jadx/sources/` 下按包名组织的 Java 源码。
- 产出：可读的 Java 代码结构。

### 2.2 关键字定位（人工 + 脚本结合）

在 `jadx/sources/` 中搜索与目标相关的关键字，常见类别：

| 关键字类别 | 示例 | 用途 |
|---|---|---|
| 业务功能词 | `login`、`pay`、`decrypt`、`encrypt`、`signature`、`token` | 定位核心业务逻辑 |
| 网络相关 | `http`、`https`、`api`、`baseUrl`、`okhttp`、`retrofit` | 定位接口层 |
| 存储相关 | `SharedPreferences`、`SQLite`、`Room`、`getString`、`putString` | 定位本地数据存储 |
| 加密相关 | `AES`、`RSA`、`Base64`、`MD5`、`SHA`、`Cipher` | 定位加解密算法 |
| 反调试/保护 | `Debug.isDebuggerConnected`、`root`、`magisk`、`safetyNet` | 定位保护机制 |

### 2.3 追踪调用链

- 从入口点出发：`MainActivity`、`Application.onCreate()`、声明的 `BroadcastReceiver`、`Service`。
- 沿方法调用关系逐层向下，用 jadx 的「查找用途 / 查找声明」功能追踪。
- 产出：核心类与方法列表、业务流水线草图、加密/保护点标记。

### 2.4 smali 层面分析（如需精细修改或插桩）

```bash
# dex 转 smali
baksmali d classes.dex -o reverse/<app名>/smali

# smali 重组为 dex（修改后用）
smali a reverse/<app名>/smali -o classes-modified.dex
```

- 适用场景：在汇编层面插桩、修改返回值、绕过简单校验。

---

## 五、第 3 阶段：动态验证与运行时观察（动态，深层）

> 此阶段需 root 设备或模拟器。若环境受限（如 WMTJ 案例中无 `/dev/kvm`、Frida spawn 崩溃（旧表述，实测更正见 dynamic-env-verification.md）），可跳过，但结论需标注「未经动态验证」。

### 3.1 Frida 环境搭建

**PC 端：**

```bash
pip install frida-tools
frida --version   # 记下版本，如 16.x.x
```

**设备端：**

```bash
# 在设备上下载与 PC 端版本一致的 frida-server
# 例如 frida-server-16.0.16-android-arm64.xz
adb push frida-server /data/local/tmp/
adb shell chmod +x /data/local/tmp/frida-server
adb shell /data/local/tmp/frida-server &
```

**校验连通：**

```bash
frida-ls-devices   # 应能看到 USB/网络设备
frida -U -f com.example.app   # 附加到目标应用，应能进入 REPL
```

### 3.2 Objection 辅助（降低 Frida 门槛）

```bash
pip install objection
objection explore -g com.example.app
# 常用命令示例：
# android hooking watch class com.example.app.Auth --method "verify*"   # 监控方法调用
# android keystore list                                              # 列出密钥库
# android sslpinning disable                                        # 尝试禁用 SSL pinning
```

### 3.3 常见保护与绕过思路

| 保护类型 | 典型表现 | 常见绕过方法 |
|---|---|---|
| 签名校验 | 应用启动即退出，或某些功能不可用 | Frida hook `PackageManager` 签名检查返回预期值 |
| root 检测 | 检测到 root 提示“环境不安全” | Frida hook 检测方法返回 `false`；或用 Magisk Hide |
| SSL pinning | 抓包工具无法解密 https 流量 | Objection `android sslpinning disable`，或 Frida hook `X509TrustManager` |
| 反调试 | 检测到调试器即退出 | Frida hook `Debug.isDebuggerConnected()` 返回 `false` |
| 防截图/防录屏 | 截图为黑屏 | Frida hook 相关 Window 标志位 |

### 3.4 动态观察产出

- 被 hook 函数的参数与返回值（截图或日志保存到 `reverse/<app名>/scripts/`）
- 接口请求/响应明文（配合抓包工具）
- 运行时变量状态、内存中字符串
- 产出：动态验证笔记 `reverse/<app名>/report/dynamic-notes.md`

---

## 六、第 4 阶段：结果整合与文档输出

### 4.1 静态 + 动态交叉验证

- 静态反编译猜测的逻辑，用动态调试的实际值印证。
- 矛盾点（静态认为分支 A 会执行，动态实际走分支 B）重新审视反编译代码。
- 产出：确认后的业务流程图、伪代码、关键算法描述。

### 4.2 逆向报告模板

建议按以下章节组织报告（参考已有的 `report.md`）：

1. **执行摘要**：目标基本信息、逆向核心结论、主要发现
2. **逆向方法简述**：用了什么工具、按什么流程、每阶段产出什么
3. **业务逻辑整体流程（过程视角）**：输入 → 各处理层 → 输出，每层说明作用与关键决策
4. **关键类与方法定位**：核心类名、所在包、主要职责
5. **与参照系的差异对照**（如有参照项目）：对比项表格、差异说明
6. **未完全破解的部分与局限**：未解密段落、未能动态验证的模块、原因
7. **结论与建议后续步骤**

### 4.3 材料归档

```text
reverse/<app名>/
├── extracted/           # APK 直接解压产出
├── apktool/             # Apktool 反编译产出
├── jadx/                # jadx 反编译源码
├── smali/               # smali 层面产出（如有）
├── scripts/             # Frida 脚本、Python 辅助脚本
├── report/              # 逆向报告、动态笔记
└── checklist.md         # 本阶段自查清单（勾选完成项）
```

---

## 七、WMTJ 案例对照（已有进度自查）

| 流程阶段 | WMTJ 案例状态 | 备注 |
|---|---|---|
| 第 0 阶段 环境准备 | 已有部分工具（FFDec、apkInspector、androguard、python venv） | Frida 动态调试未搭通 |
| 第 1 阶段 拆包与资源清点 | 已完成：解压 APK，提取 `assets/App.swf` | classes.dex 仅为 AIR 壳 |
| 第 2 阶段 代码反编译与静态分析 | 已完成：FFDec 反编译 SWF，破解字符串池，定位核心类，逐槽比对 | 字符串池已完整解开（175941 字节是压缩输入，明文 302096 字节无残留，见 as3-config-binding.md 第 4 章） |
| 第 3 阶段 动态验证与运行时观察 | 部分完成：路线 A（Node 直跑 JS 历法引擎，四柱/EoT/晚子时）已完成 | 整包 APK 动态验证待会话外执行；系统 KVM 正常但 DSH 会话隔离 `/dev/kvm`，见 dynamic-env-verification.md、route-b-emulator-verification.md |
| 第 4 阶段 结果整合与文档输出 | 已完成：`report.md` | 可直接参考此报告结构 |

---

## 八、常见问题快速参考

| 问题 | 可能原因 | 建议做法 |
|---|---|---|
| `jadx` 反编译后代码全是混淆命名（a, b, c） | 应用做了代码混淆 | 搜索字符串常量、API 调用、系统类交叉引用定位；配合动态调试 |
| `apktool` 反编译后 `AndroidManifest.xml` 是二进制 | 未正确反编译 | 确认用 `apktool d` 而非直接解压；检查 `apktool.jar` 版本 |
| Frida attach 失败 | 设备未 root、frida-server 版本不匹配、进程未启动 | 先 `adb root`；确保 frida-server 与 PC 端 `frida-tools` 版本一致；确保目标应用已启动 |
| 抓包看不到 https 流量 | SSL pinning 或系统不信任抓包证书 | 安装抓包工具根证书到系统/用户存储；或用 Objection/Frida 禁用 pinning |
| 直接修改 smali 后重签名安装闪退 | 签名不一致、smali 语法错误、依赖缺失 | 先确保 smali 语法正确；重新签名（`apktool b` + `jarsigner` 或 `uber-apk-signer`） |

---

> 提示：逆向是一个「由表及里、逐层确认」的过程。每完成一个阶段，建议在 `checklist.md` 上打勾，并把关键发现写进 `report/`，避免后续重复踩同样的点。
