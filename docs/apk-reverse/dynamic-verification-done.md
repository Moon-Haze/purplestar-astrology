# 历法内核动态验证：绕开设备，把 APK 的 JS 引擎直接跑起来

> 对象：`WMTJ-Pro64-2.5.26.apk` 解出的 `.wmtj-re/jwstr/WMTJ_calendar_engine.js` 与 `jwstr_9377K_2_ALONE.bin`（辅助入口 JS）。
> 背景：此前所有文档都标「全程静态，未经动态验证」，理由是第 3 阶段环境受限（无 `/dev/kvm`、无设备、Frida CLI 未装，见 `dynamic-env-verification.md`）。本文证明：**这条限制只挡住了「在 Android 里跑整包」，挡不住「把历法内核单独跑起来」**——因为那个内核是纯 JS，对环境零依赖。
> 证据标记：**observed** = 本轮实测直接跑出；**inferred** = 由实测推断；**unknown** = 仍未验证。

---

## 一、先想清楚：这个 APK 的「动态」到底指什么

传统 APK 动态验证是「装到手机上、用 Frida hook 方法、看运行时变量」。但这份 APK 的结构特殊（见 `native-analysis.md` / `js-calendar-engine.md`）：

- native 层（5 个 `.so`）是 Adobe AIR 运行时 + 第三方库，**没有排盘业务代码**；
- DEX 只是 AIR 壳；
- 真正的排盘逻辑分两层：安星流程在 SWF 的 AS3（混淆过），**历法内核在内嵌 WebView 的一段 205KB JS 里**。

所以「动态验证」其实有两个层次，可以分开打：

| 层次 | 能不能脱离设备 | 验证对象 |
|---|---|---|
| 历法内核（JS） | **能**，Node 直接跑 | 干支四柱、农历、节气、真太阳时、置闰 |
| 安星流程（AS3） | 难，需要 Flash/AIR 运行时 + FFDec 的 P-code 解释执行 | 十四主星落宫、四化打标、大限流年 |

本文拿下第一层。第二层仍需设备或 AS3 解释器，属 unknown。

---

## 二、为什么 JS 引擎能脱离 APK 直接跑（observed）

先探依赖，再下结论。对引擎文件做全文词频扫描：

- `AirBridge` / `StageWebViewBridge` / `window` / `document` / `navigator` / `console` 命中数**全是 0**；
- `alert` 命中 3 次，只在 `year2Ayear` 的越界提示里，跑正常日期不会触发；
- 唯一的对外出口是辅助 JS 里的 `getParam2`，它调 `AirBridge.evoke(json)` 把结果回传 AS3——**但 `getParam2` 可以不调，直接调它内部的 `getParam` 拿返回值数组**。

辅助 JS（`jwstr_9377K_2_ALONE.bin`，4217 字符）里定义了完整入口 `getParam(_year,_month,_day,_time,_tz,_longitude,xltype)`，返回 `[农历, 四柱, 节气数组, 真太阳时, 月长, 历法类型]`。

于是验证方法变得很简单：**把两段 JS 拼起来，丢进 Node 的 `vm` 沙箱跑，调 `getParam` 黑盒取数**。脚本骨架（只读，未落盘，可直接复跑）：

```js
const fs=require('fs'), vm=require('vm');
const engine=fs.readFileSync('.wmtj-re/jwstr/WMTJ_calendar_engine.js','utf8');
const helper=fs.readFileSync('.wmtj-re/jwstr/jwstr_9377K_2_ALONE.bin','utf8');
const ctx={alert:()=>{},escape,encodeURIComponent,decodeURIComponent,
  Number,String,Math,Object,Array,Date,parseInt,parseFloat,isNaN,console,AirBridge:{evoke:()=>{}}};
vm.createContext(ctx);
vm.runInContext(engine+'\n'+helper,ctx,{timeout:10000});
const r=ctx.getParam(2011,6,24,'07:45',8,120.15,0);
```

加载一次成功。顶层对象 `JD`/`XL`/`oba`/`obb`/`SSQ`/`Lunar` 与入口 `getParam`/`getJQ` 全部可用——**APK 的历法内核就此变成了一个可黑盒调用的本地函数**。

> 踩坑：引擎输出用了 JS 的 `escape()`，产出 `%u8F9B` 这类码，`decodeURIComponent` 解不了。要按 `%uXXXX` 逐段转 `String.fromCharCode`。这是纯解码问题，不影响引擎本身。

---

## 三、实测结果一：四柱与本仓逐字段对拍（observed）

拿 4 个样例，把 APK 引擎的四柱与本仓 `lunar-typescript@1.8.6` 对比。本仓用 `Solar.fromYmdHms(...).getLunar()` 取四柱（民用时，未经真太阳时校正）。

| 样例 | APK 引擎四柱 | 本仓 lunar 四柱 | 一致 |
|---|---|---|---|
| 2011-06-24 07:45 东经120.15 | 辛卯 甲午 庚戌 庚辰 | 辛卯 甲午 庚戌 庚辰 | ✅ |
| 2024-02-10 12:00 东经116.4 | 甲辰 丙寅 甲辰 庚午 | 甲辰 丙寅 甲辰 庚午 | ✅ |
| 2000-01-01 00:30 东经121.47 | 己卯 丙子 戊午 壬子 | 己卯 丙子 戊午 壬子 | ✅ |
| 1987-05-15 23:30 东经113.26 | 丁卯 乙巳 **乙丑** 丙子 | 丁卯 乙巳 **甲子** 丙子 | ❌ |

前三例四柱逐字一致，再次印证 `calibration-precision.md` 的「同源同表」结论。第四例的差是**晚子时日柱换日**：

- APK 真太阳时算得 23:06:44，仍在晚子时（23:00–01:00），日柱取了**次日乙丑**；
- 本仓用民用时 23:30，日柱仍取**当日甲子**。
- 验证：把本仓时间换成次日 00:06:44，日柱正是乙丑——差异来源确认为「是否晚子时换日」，与真太阳时本身无关（本仓默认晚子时不换日，见 AGENTS.md 与 `--late-zi` 两盘对照）。

这是**静态分析看不出来、跑起来才暴露的行为差异**，是本次动态验证最有价值的产出之一。

---

## 四、实测结果二：均时差（EoT）确实计入（observed）

此前 `js-calendar-engine.md` 推断 APK「默认把均时差计入真太阳时」（本仓默认只做经度校正、需 `--eot`）。动态验证给出直接证据。

方法：固定在**东经 120°**（经度校正的基准经线），如果引擎只做 `(经度−120)×4 分钟`，那么任何时刻都该是 12:00:00。实测四个节气日 12:00：

| 日期 | 真太阳时 | 相对 12:00 偏移 |
|---|---|---|
| 2024-03-20 春分 | 11:52:36 | −7 分 24 秒 |
| 2024-06-21 夏至 | 11:58:09 | −1 分 51 秒 |
| 2024-09-23 秋分 | 12:07:42 | +7 分 42 秒 |
| 2024-12-21 冬至 | 12:01:52 | +1 分 52 秒 |

在基准经线上仍随季节摆动 ±7 分钟——这正是**均时差**的典型曲线（秋分前后最大正、春分前后最大负）。结论：`mingLiBaZi` 的默认真太阳时**含 EoT**，本仓要对齐必须开 `--eot`。observed。

---

## 五、实测结果三：经度校正是每度 4 分钟（observed）

同样 2024-02-10 12:00，换经度看真太阳时：

| 经度 | 真太阳时 | 相对东经120°偏移 |
|---|---|---|
| 116.4° | 11:31:26 | −14 分 24 秒 |
| 120° | 11:45:50 | 基准 |
| 121.47° | 11:51:43 | +5 分 53 秒 |

116.4° 差 3.6° → 3.6×4=14.4 分钟（实测 −14:24）；121.47° 差 1.47° → 1.47×4=5.88 分钟（实测 +5:53）。每度 4 分钟校正精确成立；基准 120° 那天的 11:45:50 与 12:00 的差（−14:10）则是当日 EoT。observed。

---

## 六、两条动态验证路线（回答「怎么做」）

### 路线 A：本机直跑 JS 历法内核（本文已完成，推荐）

适用：验证历法口径（四柱/农历/节气/真太阳时/置闰），不需要设备。

1. 从 `.wmtj-re/jwstr/` 取 `WMTJ_calendar_engine.js` + `jwstr_9377K_2_ALONE.bin`；
2. Node `vm` 建沙箱，注入 `alert`/`escape`/`encodeURIComponent`/`AirBridge` 等桩；
3. 拼接两段 JS 一次 `runInContext`，调 `getParam(...)` 黑盒取数；
4. 与本仓 `lunar-typescript` / CLI 排盘对拍，差异逐条归因。

优点：零设备、可批量、可回归。缺点：只覆盖历法层，安星流程（AS3）碰不到。

### 路线 B：Android 真机/模拟器跑整包（环境当前不具备）

适用：验证安星流程（十四主星落宫、四化打标、大限流年）与 UI 联动。当前阻塞与解法：

| 阻塞项 | 实测状态 | 解法 |
|---|---|---|
| `/dev/kvm` | 不存在 | 用软件模拟（ARM 镜像 + QEMU 慢速），或换有硬件加速的机器 |
| 家目录只读 | `/home/swix` 不可写 | 把 SDK/工具链放到可写工作区 |
| adb 无设备 | `adb devices` 空 | 连真机（开 USB 调试）或起模拟器 |
| Frida CLI | 未安装（仅 Python 模块 17.28.1） | 在可写 venv 里 `pip install frida-tools` |
| APK 是 AIR 应用 | 逻辑在 SWF/JS，非 DEX | hook 点要选 WebView 的 `AirBridge.evoke` 或 AS3 方法，不是普通 Java 方法 |

路线 B 的核心思路：因为排盘结果最终通过 `AirBridge.evoke(json)` 从 JS 回传 AS3，最省事的 hook 点不是去逆混淆 AS3，而是**在 WebView 里拦截 `getParam` 的返回值**——这跟路线 A 拿到的东西是同一个，等于用真机再确认一遍路线 A 的结论。要验证安星流程，再往下 hook `92CD6K(slot,亮度)` 这类落宫 API 或读 `2654K` 宫位数组。

---

## 七、结论与口径更新（observed / inferred / unknown）

- **observed**：APK 的历法内核已在 Node 中动态跑通，四柱/农历/节气/真太阳时均可黑盒取数；四柱与本仓 3/4 逐字一致；第 4 例差异来自晚子时换日；EoT 默认计入；经度每度 4 分钟精确成立。
- **inferred**：路线 A 的黑盒结果足以替代真机做历法口径回归——因为跑的就是 APK 自己的引擎字节，不是复刻实现。
- **unknown**：安星流程（AS3）仍未动态验证（需 Flash/AIR 运行时或路线 B）；`oba.getHuiLi` 回历意图未定；完整 APK 的 UI 联动未测。

**口径更新**：此前「全程静态、未经动态验证」应修正为——**历法内核已动态验证（路线 A），安星流程与 UI 仍未动态验证**。本文与 `dynamic-env-verification.md` 互为补充：后者说明第 3 阶段为何卡住，本文说明哪一层其实不必卡。
