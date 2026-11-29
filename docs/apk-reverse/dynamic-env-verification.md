# 第 3 阶段动态验证环境限制：本次实测

> 逆向文档（`report.md`、`materials.md`、`index.md`、`wmtj-unresolved.md`）反复声称「无 `/dev/kvm`、家目录只读、Frida spawn 崩溃，故第 3 阶段动态验证未完成」。这些是阻塞类结论，本会话实测复核一次，避免照搬旧结论。结论：**核心限制成立**，但细节与旧表述有出入，下面逐条更正。

## 实测命令与输出

在仓库根执行，时间 2026-11-29（`Asia/Shanghai`）：

| 检查项 | 命令 | 实测结果 |
|---|---|---|
| KVM 虚拟化 | `[ -e /dev/kvm ]` | **不存在** → 无法起硬件加速安卓模拟器 |
| 家目录写权限 | `[ -w "$HOME" ]`（`$HOME=/home/swix`） | **只读** → 无法在家目录放 Frida/工具配置 |
| Frida CLI | `command -v frida` | **未安装**（命令行工具缺失） |
| Frida Python 模块 | `python3 -c 'import frida; print(frida.__version__)'` | **17.28.1 已安装** → 模块在，CLI 不在 |
| adb 设备 | `adb devices -l` | daemon 自动启动，但**无已连接设备**（List of devices attached 为空） |
| USB 总线 | `ls /dev/bus/usb/` | **不存在** → 无 USB 直通的实体机 |

## 与旧表述的差异（更正）

1. **「Frida spawn 崩溃」** —— 本会话无法复现：当前 Frida CLI 根本没装（`command -v frida` 空），只有 Python 模块 17.28.1。旧结论里的「spawn 崩溃」应是早期环境的观察，本次实测的阻塞点是「CLI 缺失 + 无设备」，不是崩溃。两者都导致第 3 阶段做不了，但原因不同。
2. **「无 `/dev/kvm`」与「家目录只读」** —— 实测**成立**，与旧表述一致。
3. **新增**：adb 无设备、无 USB 总线——即便装了 Frida CLI 也没有可 attach 的目标。这是比旧表述更彻底的阻塞。

## 结论

第 3 阶段动态验证**确实做不了**，阻塞链完整且经本次实测确认：无 KVM（起不了模拟器）+ 无 USB/adb 设备（连不上真机）+ 家目录只读（工具配置受限）+ Frida CLI 缺失（无法插桩）。因此所有排盘结论仍只能依赖静态反编译与逐槽比对，这一局限声明有效。

若要解锁第 3 阶段，需要：装 Frida CLI（`pip install frida-tools`）、提供一台已 root 的安卓设备或 `/dev/kvm` 可用的模拟器、并解决家目录只读（工具配置改放工作区内）。这些超出当前环境，本次不做。
