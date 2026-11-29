# 路线 B 动态验证：在这台机器上跑整包 APK 的完整方案

> 回答用户问的「系统里有 kvm，B 路线如何跑」。本文是**实测诊断 + 可执行方案**，不是空谈。
> 用户说法与实测的关系：系统**确实有 KVM**（CPU 有 `svm`、`kvm`/`kvm_amd` 模块已加载、用户也在 kvm 组里），但在 DSH 会话沙箱里**看不到 `/dev/kvm` 节点**——这是会话隔离造成的，不是系统没开虚拟化。
> 证据标记：**observed** = 本轮命令实测；**inferred** = 由实测推断；**unknown** = 需用户手动验证。

---

## 一、先说结论（observed + inferred）

1. **系统层面 KVM 是好的**：AMD CPU（`svm` 标志）、`kvm` + `kvm_amd` 模块已加载、`/etc/group` 里 `kvm:x:991:...,swix` 有你。
2. **DSH 会话里摸不到 `/dev/kvm`**：`/dev/kvm` 文件不存在；`/proc/self/mountinfo` 显示 `/dev` 在会话里被换成了一个 tmpfs（挂载源 `0:146`，rw 但是空设备集），宿主 devtmpfs（`0:9`）被盖住了。当前进程的组只有 `1000(swix),65534(nobody)`，**不在 kvm 组**——会话启动时组继承没带上。
3. **但 Android SDK 和现成 AVD 都在**：`/home/swix/Android/Sdk` 有 emulator、platform-tools、system-images；已有 `wmtj34`（x86_64 / Android 34）和 `wmtj`（arm64 / Android 30）两个 AVD。
4. **关键坑**：APK 只有 `arm64-v8a` 一个 ABI 的 so（见 `native-analysis.md`）。而 x86_64 AVD 虽然有 KVM 加速，跑 arm64 so 需要 ARM 翻译（Android 11+ 的 `arm64 on x86_64` 支持很不完整，且这个 AIR 应用还依赖 WebView）。**能装但 so 加载大概率失败**。真正能跑 arm64 so 的是 `wmtj` 那个 arm64 AVD，但在 x86_64 主机上 **KVM 加速不了 arm64 guest**（KVM 只加速同架构），只能走 TCG 软件模拟——慢，但能跑。

所以 B 路线要分两个任务看：

| 任务 | 需要的 guest | KVM 能否加速 | 可行性 |
|---|---|---|---|
| 验证 AS3 排盘流程 | 任意能加载 App.swf 的环境 | — | arm64 模拟器（软件模拟）或真机 |
| 验证 WebView JS 历法 | 任意 android，需 WebView | x86_64 可 | x86_64 AVD（KVM 可用但会话内摸不到节点） |

---

## 二、环境实测清单（observed，全部本轮命令输出）

### 2.1 KVM 的三层矛盾

```text
CPU 标志:        svm（有硬件虚拟化）
内核模块:        kvm_amd 270336 / kvm 1601536  ← 已加载
/etc/group kvm:  kvm:x:991:libvirt-qemu,qemu,swix  ← 你在组里
当前进程 id:     uid=1000(swix) groups=1000(swix),65534(nobody)  ← 会话内不在 kvm 组
/dev/kvm:        不存在（No such file or directory）
/proc/devices:   无 kvm 字符设备项
mountinfo /dev:  会话内是 tmpfs(0:146) 覆盖了宿主 devtmpfs(0:9)
```

结论：**KVM 在你的真实系统上是好的，DSH 会话把设备节点和组都隔离掉了**。这也解释了为什么旧文档 `dynamic-env-verification.md` 写「`/dev/kvm` 不存在」——那是会话视角，不是系统视角。

### 2.2 Android 工具链（observed，比旧文档丰富得多）

```text
adb:              /usr/bin/adb（版本见下）
emulator:         /home/swix/Android/Sdk/emulator/emulator
SDK 根目录:       /home/swix/Android/Sdk（含 cmdline-tools / platform-tools / build-tools / system-images）
现有 AVD:         wmtj34(x86_64, android-34, google_apis)
                  wmtj  (arm64-v8a, android-30, google_apis)
sys-images:       android-34/google_apis/x86_64
                  android-30/google_apis/arm64-v8a
adb devices:      空（无设备连接，daemon 已自启）
Frida:            CLI 无；python frida 模块 17.28.1 + frida_tools 已装（可 pip install frida-tools 补 CLI）
家目录:           /home/swix 只读；工作区可写
```

旧文档说「家目录只读」在 DSH 会话里是对的；但你的真实系统里家目录大概是可写的——同样是会话隔离造成的。

---

## 三、三条可执行路线（按推荐度排序）

### 路线 B1：真机（最省事，绕开所有模拟器问题）

前提：一台 Android 手机，开 USB 调试。

1. 手机 USB 连到机器，**在 DSH 会话外用普通终端**执行（会话里 `/dev/bus/usb` 不存在，看不到 USB 设备）：

   ```bash
   adb devices                      # 应看到设备 serial
   adb install apk/WMTJ-Pro64-2.5.26.apk
   ```

2. `frida-server` 推送到手机并启动（需 root 或 Frida Gadget；AIR 应用非脱壳场景通常可挂）：

   ```bash
   adb push frida-server /data/local/tmp/ && adb shell 'chmod +x /data/local/tmp/frida-server && /data/local/tmp/frida-server &'
   frida -U -f com.xxx.wmtj -l hook.js     # 在会话外终端跑
   ```

3. hook 点（按价值排序）：
   - **最高价值**：WebView 里的 `AirBridge.evoke(json)` 或 JS 的 `getParam` 返回值——直接拿到历法输出，跟路线 A 对拍；
   - 安星流程：hook AS3 落宫 API `92CD6K(slot,亮度)`（需先定位 SWF 里的 MethodInfo，见 `shensha-methods.md`）；
   - 读宫位数组 `2654K`。

### 路线 B2：arm64 模拟器（能用真 so，但软件模拟慢）

APK 只有 arm64 so，所以**只有 arm64 guest 才能原生加载这些 so**。

1. 在**会话外的普通终端**（能看到 `/dev/kvm` 且有 kvm 组）启动现有 `wmtj` AVD：

   ```bash
   export ANDROID_SDK_ROOT=/home/swix/Android/Sdk
   $ANDROID_SDK_ROOT/emulator/emulator -avd wmtj -no-snapshot -memory 2048 &
   ```

   - 注：x86_64 主机跑 arm64 guest 走 QEMU TCG 软件模拟，KVM **帮不上忙**（KVM 只加速同架构 guest）；启动会明显慢（分钟级），但能跑。
2. 装 APK + 起 Frida（同 B1 步骤 2–3，把 `-U` 换成 `-D emulator-5554` 或让 adb 自动选唯一设备）。
3. 如果嫌慢：可以用 `wmtj34` x86_64 AVD 试装，看 AIR 是否能通过 ARM 翻译跑起来（`observed` 未知，需实测），但 `libCore.so` 是 arm64 AIR 运行时，大概率 `INSTALL_FAILED_NO_MATCHING_ABIS`。

### 路线 B3：x86_64 AVD + KVM（最快，但跑不了这个 APK 的 so）

`wmtj34` 是 x86_64 guest，KVM 能加速，但 APK 没 x86_64 so，**装不上或 so 加载失败**。可用于验证 WebView JS 历法（把路线 A 的 JS 塞进浏览器跑），但不覆盖安星流程。仅作备选。

---

## 四、为什么必须在 DSH 会话外跑（关键）

实测证据：

- DSH 会话进程在 `dsh-subprocess-*.scope`，`/dev` 被换成 tmpfs，`/dev/kvm` 不可见；
- `sudo` 被 `no new privileges` 标志挡住，无法在会话内提权；
- `/dev/bus/usb` 不存在，USB 真机也看不到；
- `nsenter`/`unshare`  namespace 操作被安全策略拦（本会话不允许）。

**所以：所有需要设备节点的命令（emulator 启动、adb 连真机、frida-server）都要在 DSH 之外的普通终端里执行**。在 DSH 会话里只能做不需要设备的部分——比如路线 A 那种纯 JS 验证、写 hook 脚本、分析 logcat 文本。这是 B 路线最大的操作边界，先讲清楚免得白试。

---

## 五、推荐的最小验证闭环（用户在会话外执行）

目标：验证「APK 输出的历法参数 = 路线 A 从 JS 直接跑出的结果」，并尝试看安星流程。

1. 会话外终端启动 arm64 AVD（B2）或连真机（B1）；
2. `adb install apk/WMTJ-Pro64-2.5.26.apk`；
3. 启动 app，用 `frida` 挂到 WebView 进程，hook `getParam`/`AirBridge.evoke`，导出 3–5 个出生时间的 JSON；
4. 回 DSH 会话里，用 `dynamic-verification-done.md` 的路线 A 脚本对同样 3–5 个时间跑一遍，逐字段对拍；
5. 若一致 → **历法层的动态验证从「JS 引擎自跑」升级为「整包运行结果确认」**；若不一致 → 说明 AS3 传给 JS 的参数（时区/经度/xltype）与我假设的不同，顺着查 `getParam` 入参。

---

## 六、口径更新建议

- `dynamic-env-verification.md` 的「`/dev/kvm` 不存在」应标注为**DSH 会话视角**，系统层面 KVM 是好的（本文 2.1 实测）。
- 「Frida CLI 缺失」仍是会话内事实，但 python `frida`/`frida_tools` 模块已装，会话外 `pip install frida-tools` 即可补 CLI。
- 整包动态验证仍未完成（本文给方案，未实际跑通），状态保持 **unknown**，等用户在会话外执行后再回填。
