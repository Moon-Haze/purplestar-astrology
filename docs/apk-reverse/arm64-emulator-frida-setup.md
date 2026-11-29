# 路线 B2 落地：arm64 模拟器 + frida 跑整包 APK

> 回答「启动现成的 wmtj AVD（软件模拟）→ 装包 → frida，具体怎么实现，系统里有 uv」。
> 本文是**在你本机普通终端照抄执行**的流程，不是 DSH 会话内命令——会话里 `/dev/kvm`、`/dev/bus/usb` 都不可见（见 `route-b-emulator-verification.md` 2.1），所有碰设备节点的步骤必须在会话外跑。
> 标记：**observed** = 本轮在会话里已实测查询；**inferred** = 由实测推断；**unknown** = 需你执行后确认。

---

## 零、先记住三个已查实的坐标（observed）

| 项目              | 值                                                                         | 来源                       |
| ----------------- | -------------------------------------------------------------------------- | -------------------------- |
| APK 包名          | `air.com.ziwei001.zwmobilepro`（versionName 2.5.26 / versionCode 2005026） | `aapt dump badging` 实测   |
| AVD 名            | `wmtj`（arm64-v8a / android-30 / google_apis）                             | `emulator -list-avds` 实测 |
| SDK 根            | `/home/swix/Android/Sdk`（emulator 版本 37.3.10.0）                        | 实测                       |
| uv                | `/usr/bin/uv` 0.13.10                                                      | `uv --version` 实测        |
| Python frida 模块 | 17.28.1（frida + frida_tools 已在默认环境）                                | 实测                       |

**最关键的一条**：frida 客户端版本必须和 frida-server **完全一致**（17.28.1 ↔ 17.28.1），否则 attach 会失败。下面第 1 步会让你先确认版本号，再下对应版本的 server。

---

## 一、用 uv 准备 frida CLI（会话外终端）

会话里的 Python 已带 `frida` 模块，但没有 `frida`/`frida-ps` 命令行。uv 的正确姿势是 `uv tool install`，它会把 CLI 装进独立环境、不污染项目：

```bash
uv tool install frida-tools
frida --version        # 记下输出，比如 17.28.1
```

如果你 prefer 临时运行不落盘：`uvx frida-tools --version`。

> 注意：`uv tool install frida-tools` 会带它自己依赖的 `frida` 版本，**这个版本可能与会话里的 17.28.1 不同**。以 `frida --version` 的输出为准去下 server——不要想当然用 17.28.1。
>
> 如果想版本可控，可以锁：`uv tool install 'frida-tools==<对应版本>'`，但简单起见先按 `frida --version` 实际输出走。

---

## 二、启动 arm64 AVD（软件模拟，慢但能跑）

开一个终端，设好 PATH 后启动：

```bash
export ANDROID_SDK_ROOT=/home/swix/Android/Sdk
export PATH=$ANDROID_SDK_ROOT/emulator:$ANDROID_SDK_ROOT/platform-tools:$PATH

emulator -avd wmtj -no-snapshot -no-boot-anim -memory 2048
```

几个必须知道的点（inferred，基于前面 KVM 实测）：

- **为什么不用 `wmtj34`**：那个是 x86_64，KVM 能加速，但 APK 只有 `arm64-v8a` 的 so，装包会 `INSTALL_FAILED_NO_MATCHING_ABIS`；
- **为什么 arm64 会慢**：x86_64 主机上的 KVM 只加速同架构 guest，加速不了 arm64，emulator 自动回退到 QEMU TCG 软件模拟——**KVM 在这条路线里帮不上忙**，开机和.app 启动都是分钟级，耐心等；
- `-no-boot-anim` 和 `-memory 2048` 是为了少折腾、别在软件模拟下把内存吃爆。

另开一个终端确认起来了：

```bash
export PATH=/home/swix/Android/Sdk/platform-tools:$PATH
adb wait-for-device
adb shell getprop ro.product.cpu.abi    # 应看到 arm64-v8a
```

---

## 三、装包 + 拿 root + 推 frida-server

同一个终端继续：

```bash
# 1) 装 APK（用第一步查到的包名核对）
adb install -r apk/WMTJ-Pro64-2.5.26.apk
adb shell pm path air.com.ziwei001.zwmobilepro   # 确认装上了

# 2) 拿 root（google_apis 的 arm64 image 是 userdebug，一般可以）
adb root
adb remount

# 3) 下载与客户端版本一致的 frida-server（把 17.28.1 换成你 frida --version 的输出）
VERSION=17.28.1
wget https://github.com/frida/frida/releases/download/${VERSION}/frida-server-${VERSION}-android-arm64.xz
xz -d frida-server-${VERSION}-android-arm64.xz
mv frida-server-${VERSION}-android-arm64 frida-server

# 4) 推到设备并启动
adb push frida-server /data/local/tmp/frida-server
adb shell chmod 755 /data/local/tmp/frida-server
adb shell /data/local/tmp/frida-server &
adb shell ps -A | grep frida-server     # 确认在跑
```

> 如果 `adb root` 失败（设备是 user 版），换用 `wmtj` AVD 的 userdebug 镜像，或走真机 + Frida Gadget——这是 unknown，需你实测确认。

---

## 四、hook：抓 WebView 桥里传的历法参数

前面逆向已经确认：AS3 与 WebView JS 的桥是 `StageWebViewBridge`，JS→AS3 走 `tuopa:`/`about:` 自定义 scheme + btoa(JSON)，AS3→JS 走 `evaluateJavascript`（见 `jwstr-embedded-data.md`）。所以最直接的 hook 点就是 WebView 的这两个方法——抓到 URL/脚本再 base64 解码，就能看到历法参数。

写一个最小 `hook.js`：

```javascript
Java.perform(function () {
	var WebView = Java.use("android.webkit.WebView");

	// AS3 -> JS：tuopa:/about: scheme 藏在 loadUrl 里
	WebView.loadUrl.overload("java.lang.String").implementation = function (url) {
		if (url.indexOf("tuopa:") === 0 || url.indexOf("about:") === 0) {
			console.log("[AS3→JS] " + url);
		}
		return this.loadUrl(url);
	};

	// JS -> AS3：evaluateJavascript 传回 doCall / 历法 JSON
	WebView.evaluateJavascript.implementation = function (script, cb) {
		console.log("[JS→AS3] " + script);
		return this.evaluateJavascript(script, cb);
	};
});
```

起 frida（`-f` 让它 spawn 后注入，能抓到启动期参数）：

```bash
frida -U -f air.com.ziwei001.zwmobilepro -l hook.js
```

> 如果 `loadUrl` 抓不到（AIR 的 StageWebView 可能走 `WebViewClient.shouldOverrideUrlLoading`），再加一段 hook 那个方法——这是 unknown，实测时按输出调整。

预期能拿到的是 `getParam` 那一路的六元组 `[农历, 四柱, 节气数组, 真太阳时, 月长, 历法类型]`，base64 解出来跟路线 A 对拍。

---

## 五、验证闭环（把动态转成结论）

1. 在模拟器/真机里跑起 app，用 frida 导出 3~5 个出生时间的历法 JSON；
2. 回 DSH 会话里，用 `dynamic-verification-done.md` 的路线 A 脚本对同样时间跑一遍（那个零设备、纯 Node `vm`）；
3. 逐字段对拍：
    - 一致 → 历法层从「JS 引擎自跑」升级为「**整包运行结果确认**」；
    - 不一致 → 多半是 AS3 传给 JS 的入参（时区/经度/xltype）与我假设的不同，顺 `getParam` 入参查。

---

## 六、常见坑（省得你白试）

- **session 外执行**：emulator / adb / frida-server 都要在普通终端，DSH 会话里看不到 USB 和 KVM 设备（已在 `route-b-emulator-verification.md` 实测）；
- **版本对齐**：frida-server 版本 ≠ `frida --version` → attach 失败，这是最高频坑；
- **arm64 软件模拟超时**：启动/注入都慢，frida 命令似乎卡住时先 `adb shell ps -A | grep frida-server` 确认 server 还活着；
- **`adb root` 失败**：image 是 user 版就拿不到 root，换 userdebug 镜像或真机 + Gadget；
- **抓不到桥数据**：`loadUrl` 没输出时补 hook `shouldOverrideUrlLoading`。

---

## 七、状态口径

整包动态验证**仍未实际跑通**（本文是方案 + 已查实的坐标），状态保持 **unknown**。等你按上面执行后把 frida 输出贴回来，我再帮你和路线 A 对拍、回填结论。
