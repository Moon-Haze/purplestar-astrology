# APK 逆向动态验证环境搭建指南（WMTJ 案例补充）

> 本文是 `playbook.md` 第 3 阶段（动态验证与运行时观察）的详细落地指南，与 WMTJ 案例已有报告配套使用。写作口径：**过程优先、通俗语言、少堆代码细节**。如果你只想知道「做什么、按什么顺序、怎么确认做对了」，直接看各节的「输入 → 动作 → 输出 → 校验」表格即可。
>
> ⚠️ **实测更正**：文中多处「Frida spawn 崩溃」是早期会话的历史观察。2026-11-29 本会话实测：`/dev/kvm` 不存在、家目录只读成立，但 spawn 崩溃无法复现——当前 Frida CLI 根本没装（只有 Python 模块 17.28.1）、adb 无设备、无 USB 总线。阻塞结论不变、原因不同，详见 [dynamic-env-verification.md](dynamic-env-verification.md)。下文涉及 spawn 崩溃处按此更正理解。

---

## 0. 开始前：合法边界与心态

- 仅在**自己有权分析的应用**、或为**安全研究 / 学习交流**等合法场景下使用；遵守当地法律法规与应用许可协议。
- 动态验证的本质：在应用真正运行时，把关键函数“拦截”下来，看进什么参数、返回什么值，从而印证静态反编译的猜测。
- 动态验证是“锦上添花”，不是“必须先做”。WMTJ 案例已经证明：静态反编译 + 逐槽比对也能得出核心结论。如果环境多次尝试仍搭不通，完全可以保持“未经动态验证”的口径，在报告中明确标注即可。

---

## 1. 环境准备清单（做一次，复用多份）

| 检查项 | 为什么需要 | 怎么校验 |
|---|---|---|
| JDK 11+ | Apktool / jadx 等工具依赖 Java 运行时 | `java -version` 能输出版本号 |
| Android SDK 平台工具（adb） | 与设备通信、推送文件、查看进程 | `adb --version` 可用，`adb devices` 列出设备 |
| 一台 root 安卓设备或模拟器 | Frida 需要在设备上以较高权限运行 frida-server | `adb root` 成功，`adb shell id` 返回 `uid=0(root)` |
| PC 端 Python 与 pip | 安装 frida-tools、objection | `pip --version` 可用 |
| 工作目录 `reverse/<app名>/` | 存放提取的资源、反编译产出、脚本与报告 | `ls reverse/<app名>/` 看到子目录 |

> 若无实体 root 手机，可先用夜神、逍遥等模拟器；多数模拟器默认带 root，可直接 `adb root`。

---

## 2. PC 端与设备端 Frida 环境逐步搭建

总体思路：**PC 端装 frida-tools → 找到与设备架构和版本匹配的 frida-server → 推到设备 → 启动 → 验证连通 → 附加目标进程**。下面每一步都给出「输入 → 动作 → 预期输出 → 校验方式」。

### 2.1 PC 端安装 frida-tools

| 项目 | 内容 |
|---|---|
| 输入 | 一台可联网的 PC，已安装 Python 与 pip |
| 动作 | 建议在项目内或 `/tmp` 建一个虚拟环境，避免污染系统 Python；执行 `pip install frida-tools`（版本自行记下，例如 16.x.x） |
| 预期输出 | 安装成功，终端可运行 `frida` 及 `frida-ls-devices` |
| 校验方式 | 运行 `frida --version`，看到版本号且不报 `command not found` |

> 家目录只读限制：如果 PC 端家目录不可写（WMTJ 案例已知限制），把虚拟环境与工具放到 `/tmp` 或项目内子目录（例如下面新建的 `.wmtj-re/frida-env/`，**该目录尚未创建、只是建议落点**），用 `uv venv --target` 或 `pip install --target <目录>` 安装，再用该目录下的 `bin/frida` 运行；不必强行写入家目录。

### 2.2 确认设备架构并下载匹配的 frida-server

| 项目 | 内容 |
|---|---|
| 输入 | 已通过 adb 连接的安卓设备；PC 端 frida-tools 版本（如 16.0.16） |
| 动作 | 在 PC 端运行 `adb shell getprop ro.product.cpu.abi`，读出设备架构（常见 `arm64-v8a`、`armeabi-v7a`、`x86_64`）；去 Frida 发布页下载**版本号与 PC 端一致、架构与设备匹配**的 `frida-server-<版本>-android-<架构>.xz` |
| 预期输出 | 本地下载到对应的 `.xz` 压缩包 |
| 校验方式 | 文件名里的版本号与 `frida --version` 一致；架构与 `adb shell getprop ro.product.cpu.abi` 的输出一致 |

### 2.3 把 frida-server 推送到设备

| 项目 | 内容 |
|---|---|
| 输入 | 下载好的 frida-server 压缩包；已 root 的设备 |
| 动作 | 在 PC 端解压出 `frida-server` 二进制；执行 `adb push frida-server /data/local/tmp/`，再执行 `adb shell chmod +x /data/local/tmp/frida-server` |
| 预期输出 | 文件推送完成，设备上可执行 |
| 校验方式 | 运行 `adb shell ls -l /data/local/tmp/frida-server`，看到文件存在且权限位带 `x` |

### 2.4 在设备上启动 frida-server

| 项目 | 内容 |
|---|---|
| 输入 | 设备上的 `/data/local/tmp/frida-server` |
| 动作 | 执行 `adb shell /data/local/tmp/frida-server &`，使其在后台运行；保持该 adb 会话不关闭，或改用 `nohup ... &` |
| 预期输出 | 服务启动并监听，不立即退出报错 |
| 校验方式 | 新开一个 adb shell，运行 `adb shell ps \| grep frida`，能看到 frida-server 进程 |

### 2.5 PC 端验证与设备的连通

| 项目 | 内容 |
|---|---|
| 输入 | PC 端 frida-tools；设备端运行中的 frida-server |
| 动作 | 运行 `frida-ls-devices` |
| 预期输出 | 列出 USB 或网络连接的设备，显示设备 ID |
| 校验方式 | 能看到目标设备，且不出现 "Unable to connect" 或连接超时 |

### 2.6 附加到目标应用进程

| 项目 | 内容 |
|---|---|
| 输入 | 目标应用包名（如 `com.example.app`）；设备上已安装并打开该应用 |
| 动作 | 运行 `frida -U -f <包名>`，尝试附加并进入 Frida REPL |
| 预期输出 | 进入 `frida>` 提示符，能执行简单 JS 表达式 |
| 校验方式 | 在 REPL 中输入 `1+1` 返回 `2`；输入 `Process.getCurrentId()` 返回目标进程 PID |

> **Frida spawn 崩溃的替代做法（WMTJ 案例已知问题）**：如果用 `-f` 让 Frida 自动启动应用时，应用直接闪退，说明 spawn 路径不可行。此时先在设备上**正常点击启动**应用，待应用完全运行后，再用 `frida -U -n <包名>` 或 `frida -U -p <PID>` 附加到已运行进程。如果启动初期的代码必须观察，可先尝试 Objection 的 `explore -g`（它会尝试 spawn），失败后再回退到“先启动后 attach”。

---

## 3. Objection 安装与常用命令

Objection 建立在 Frida 之上，提供交互式 REPL，降低直接写 Frida JS 脚本的门槛，适合快速试探。

### 3.1 安装

| 项目 | 内容 |
|---|---|
| 输入 | PC 端已安装 Python 与 pip |
| 动作 | 执行 `pip install objection`（同样建议放在项目内虚拟环境，避免家目录只读受阻） |
| 预期输出 | 安装成功，终端可运行 `objection` |
| 校验方式 | 运行 `objection --version`，看到版本号 |

### 3.2 连接目标应用

- **Spawn 模式**（Frida 启动应用并附加）：`objection explore -g <包名>`
- **Attach 模式**（附加已运行进程，先查 PID）：`objection explore -N`，或配合 `frida -U -D` 查看进程列表后指定 PID

预期输出：进入 `objection>` REPL 提示符。

### 3.3 常用命令示例（仅列命令和用途，不展开脚本）

| 目的 | Objection 命令示例 | 说明 |
|---|---|---|
| 查看已加载类 | `android classes list <关键字>` | 过滤出包含关键字的类名，方便定位目标类 |
| 监控方法调用 | `android hooking watch class <类名> --method "<方法名>"` | 方法被调用时显示参数与返回值 |
| 查看密钥库 | `android keystore list` | 列出应用密钥库条目 |
| 尝试禁用 SSL pinning | `android sslpinning disable` | hook 常见 SSL pinning 实现，使抓包可解密 https 流量 |
| 浏览文件系统 | `android file ls <路径>` / `android file cat <文件>` | 查看应用私有目录与文件内容 |
| 进入底层 Frida REPL | `frida` | 从 Objection 跳转到 Frida 原生 REPL，执行自定义 JS |

> 使用提示：Objection 命令本质上是在背后执行 Frida 脚本；如果某个命令不生效，通常是目标应用有额外保护（见下一节），此时需转回 Frida 层编写针对性 hook，而不是反复尝试同一条 Objection 命令。

---

## 4. 常见保护与绕过思路（不贴完整脚本，只讲思路）

| 保护类型 | 典型表现 | 绕过思路（过程化） |
|---|---|---|
| 签名校验 | 应用启动即退出，或某些功能不可用 | 静态定位签名校验代码（常通过 `PackageManager` 获取签名并与已知值比对）；动态 hook 该方法，强制返回“签名匹配”或跳过比对分支 |
| root 检测 | 检测到 root 提示“环境不安全”并退出 | 定位 root 检测方法（检查 `su` 二进制、Magisk 包名、测试密钥等），hook 使其始终返回 `false`；或配合 Magisk Hide / Zygisk 在系统层隐藏 root |
| SSL pinning | 抓包工具（Fiddler / Charles / Wireshark）无法解密 https 流量 | 定位应用的证书信任逻辑（常见 OkHttp `CertificatePinner` 或自定义 `X509TrustManager`），hook 使其信任任意证书；或先用 Objection 的 `android sslpinning disable` 尝试一键禁用 |
| 反调试 | 检测到调试器即退出或崩溃 | 定位 `Debug.isDebuggerConnected()`、`Debug.waitingForDebugger()` 或 `ptrace` 检测，hook 返回 `false`；或在应用启动前关掉调试标志位 |

> 原则：绕过保护的目的是观察行为，不是去除保护用于分发。每一步绕过后，建议在自查清单上记录“哪个保护、用了什么方法、观察到了什么”，避免重复踩点。

---

## 5. 针对 WMTJ 环境限制的替代方案

WMTJ 案例的已知限制：**无 `/dev/kvm`（模拟器无法硬件加速启动）、PC 端家目录只读（无法在家目录安装/写入工具）、Frida spawn 崩溃（无法通过 Frida 启动目标应用并附加）、无法启动 APK 做动态调试**。下面是逐项替代方案，以及“静态分析能补什么”“何时可以放弃动态验证”的说明。

### 5.1 无 /dev/kvm（模拟器启不来或极慢）

- **影响**：夜神、逍遥等模拟器无法硬件加速，动态调试环境搭不起来。
- **替代方案**：
  1. 改用实体 root 安卓手机（USB 调试 + `adb root`），绕过模拟器完全。
  2. 若只有无 root 手机，优先走静态分析；动态验证只做“附加已运行应用”的轻量尝试，不强求。
  3. 云端安卓实机平台作为备选，但需确认允许 root 与安装 `frida-server`。

### 5.2 家目录只读（PC 端无法写入工具）

- **影响**：`pip install` 到默认用户目录失败、frida-tools 无法安装、frida-server 解压落盘受阻。
- **替代方案**：
  1. 把 Python 虚拟环境与工具放到 `/tmp` 或项目内子目录，例如 `pip install --target <项目内目录> frida-tools`，再用该目录下的 `bin/frida` 运行。
  2. 用便携版/免安装版工具（jadx 直接解压即用，apktool 是单 jar 文件），不依赖家目录写入。
  3. frida-server 只需推到设备 `/data/local/tmp`，PC 端不必把解压后的二进制放在家目录。

### 5.3 Frida spawn 崩溃（无法通过 Frida 启动应用）

- **影响**：`frida -U -f <包名>` 或 `objection explore -g <包名>` 时应用直接闪退，无法从进程启动瞬间就开始 hook。
- **替代方案**：
  1. 先在设备上正常点击启动应用，待应用完全运行后，再用 `frida -U -n <包名>` 或 `frida -U -p <PID>` attach 到已运行进程（WMTJ 案例尚未尝试，可作为下一步）。
  2. 若 attach 后仍崩溃，说明目标应用在启动初期就有强校验（签名 / root / 反调试），此时动态验证收益递减，应回退到静态分析。
  3. 启动初期代码必须看？优先通过 smali 层面修改或重打包（去掉校验）后再动态调试，而非死磕 Frida spawn。

### 5.4 无法启动 APK 做动态调试（综合情况：静态能补什么、何时放弃动态）

**静态分析可以补齐的内容**：通过反编译（jadx 对 dex、FFDec 对 SWF）还原完整业务流水线、核心类与方法、加密 / 解密逻辑、字符串池明文、配置开关含义；通过逐槽比对验证星名落宫的一致性。WMTJ 案例中这些已全部完成，足以支撑主要结论。

**静态分析补不了的内容**：运行时变量的真实取值、某个分支在实际输入下是否真被走、内存中解密后的字符串、网络请求的明文参数、触发保护后的具体行为。这些需要动态验证，无法通过静态手段 100% 替代。

**什么时候可以放弃动态验证**：同时满足以下三条时，可以放弃动态验证，但必须在报告中明确标注“未经动态验证”：

1. 环境多次尝试仍搭不通；
2. 静态分析已覆盖所有核心算法且交叉比对一致；
3. 结论不依赖“运行时某瞬间的变量值”。

WMTJ 案例已达到上述三条，因此其报告中已标注“未经 APK 运行时动态验证，供参考”，结论口径清晰，不误导读者。

---

## 6. 动态验证环境自查清单（可直接打勾）

可复制到项目 `reverse/<app名>/checklist.md` 使用。每项打勾前应完成对应步骤并留下证据（截图或日志）。

### 第 0 阶段：环境准备

- [ ] JDK 11+ 已安装，`java -version` 正常
- [ ] adb 已安装，`adb devices` 能列出设备
- [ ] 目标设备已 root，`adb shell id` 返回 `uid=0(root)`
- [ ] 工作目录 `reverse/<app名>/` 及子目录已建立

### 第 1 阶段：Frida 环境搭建

- [ ] PC 端 `frida --version` 可用，版本已记录
- [ ] 设备架构已确认，与 frida-server 架构匹配
- [ ] frida-server 版本与 PC 端 frida-tools 版本一致
- [ ] frida-server 已推送到设备 `/data/local/tmp/` 且有执行权限
- [ ] frida-server 已在设备上启动，`adb shell ps \| grep frida` 可见进程
- [ ] `frida-ls-devices` 能看到目标设备
- [ ] 能 attach 到目标应用并进入 Frida REPL（`1+1` 返回 `2`）

### 第 2 阶段：Objection

- [ ] `objection --version` 可用
- [ ] 能用 Objection 连接目标应用（`objection explore` 进入 REPL）
- [ ] 至少成功执行一条 Objection 命令并看到输出（如 `android classes list`）

### 第 3 阶段：保护绕过试点（如目标应用有相应保护）

- [ ] 签名校验：已定位校验点，尝试绕过并记录结果
- [ ] root 检测：已定位检测点，尝试绕过并记录结果
- [ ] SSL pinning：已尝试禁用，抓包工具是否能解密 https 流量
- [ ] 反调试：已尝试绕过，应用不再因调试器退出

### 第 4 阶段：动态观察产出

- [ ] 已记录至少一个被 hook 函数的参数与返回值
- [ ] 已保存动态验证笔记到 `reverse/<app名>/report/dynamic-notes.md`

---

## 7. 与 WMTJ 案例的对照表

说明哪些动态验证步骤在 WMTJ 案例中已做、哪些因环境限制未做、未做部分对结论的影响。

| 动态验证步骤 | WMTJ 案例是否已做 | 未做原因（环境限制） | 对结论的影响 |
|---|---|---|---|
| PC 端安装 frida-tools | 未做 | 家目录只读，pip 安装受阻（可改用项目内目录尝试） | 无直接影响，结论均来自静态分析 |
| 设备端 frida-server 推送与启动 | 未做 | 无实体 root 设备可用；模拟器受无 `/dev/kvm` 限制启不来 | 无法运行时观察变量 |
| 附加目标应用进入 Frida REPL | 未做 | Frida spawn 崩溃，且无已运行进程可 attach | 同上 |
| Objection 安装与常用命令 | 未做 | 依赖上述 Frida 环境，未搭通则无法使用 | 同上 |
| 签名校验 / root 检测 / SSL pinning / 反调试绕过 | 未做 | 无法启动及附加目标应用 | 同上 |
| 动态观察函数参数、返回值、内存字符串 | 未做 | 无运行时环境 | 核心排盘逻辑已通过静态逐槽比对验证，结论可信；仅无法补充“运行时真实取值”层面的细节 |
| 动态验证笔记 `dynamic-notes.md` | 未做 | 同上 | 报告中已明确标注“未经动态验证”，结论口径清晰，不误导读者 |

---

### 小结

动态验证环境搭建的核心只有一条主线：**PC 端装工具 → 设备端跑 frida-server → 两边版本对齐 → 附加进程观察**。WMTJ 案例因无 `/dev/kvm`、家目录只读、Frida spawn 崩溃三重限制，该路径目前走不通。建议的下一步尝试是：实体手机 + 项目内目录安装工具 + 先正常启动应用后再 attach；若仍不可行，则保持现状——以静态分析为主，在报告中明确标注动态验证的缺失及其对结论的边界，这本身就是一个完整、诚实的逆向交付物。
