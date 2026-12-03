# AGENTS

本文件为在此仓库工作的 AI 助手提供指导，是项目约束与工作流纪律的**单一真相源**。

<!-- CODEGRAPH_START -->

## CodeGraph

In repositories indexed by CodeGraph (a `.codegraph/` directory exists at the repo root), reach for it BEFORE grep/find or reading files when you need to understand or locate code:

- **MCP tool** (when available): `codegraph_explore` answers most code questions in one call — the relevant symbols' verbatim source plus the call paths between them, including dynamic-dispatch hops grep can't follow. Name a file or symbol in the query to read its current line-numbered source. If it's listed but deferred, load it by name via tool search.
- **Shell** (always works): `codegraph explore "<symbol names or question>"` prints the same output.

If there is no `.codegraph/` directory, skip CodeGraph entirely — indexing is the user's decision.
<!-- CODEGRAPH_END -->

## 强制工作流：修改代码必须走 OpenSpec

**铁律：凡修改仓库代码（`scripts/`、`test/`、`tools/` 下的 `.ts`/`.as`/`.sh` 及 `package.json` 等可执行或配置变更），无论功能新增、缺陷修复还是重构，必须先走 OpenSpec 流程，严禁跳过提案直接改代码。** 仅不触碰代码的纯文档修订或只读排查例外。

按以下顺序执行，每步满足完成判据后才进入下一步：

1. **前置核对**：运行 `openspec list --specs` 查看相关能力规范，并通读本文件「项目约束（不可动）」节。
2. **创建提案（不动代码）**：调用用户级技能 `openspec-propose`（或 `openspec-new-change` + `openspec-continue-change`），在 `openspec/changes/<name>/` 产出 `proposal.md`、`design.md`、`specs/` 与 `tasks.md`。此阶段只产规划工件，不得修改代码。
3. **规范校验**：运行 `openspec validate --all`，确认全部通过、零警告。
4. **按任务实现**：提案确认后，按 `openspec-apply-change` 逐项落实 `tasks.md`，并跑完对应验证闸门（见下文「常用命令与验证闸门」）。
5. **归档折回**：验收通过后，调用 `openspec-archive-change`（或先 `openspec-sync-specs`）将增量规范折回 `openspec/specs/`，再次运行 `openspec validate --all` 确认零警告。

规范位置与工具说明：

- `openspec/specs/` 为各能力域的现行规范；`openspec/config.yaml` 的 `context` 只做指针指向本文「项目约束（不可动）」节，不复制约束。
- `openspec-*` 技能位于用户级 `~/.agents/skills/`（仓内不托管副本），也可直接调用 `openspec` CLI（`list` / `show` / `validate --all`）。

## 项目定位

本仓是**仓库根 = skill 根**的紫微斗数 AI 助手技能，三域合一（排盘 / 合盘 / 古籍与天纪检索），整仓拷入 `~/.claude/skills/` 并执行 `npm install` 即可使用。

- **`SKILL.md` 是可执行行为规范，不是文档**：改 `SKILL.md` 等同改 skill 行为。`SKILL.md` 只放每次触发必用的骨架，细则（工作流、参数表、输出契约、合盘与排障）放 `references/`（三级渐进披露），命令统一写 `node scripts/purple-star.ts`。
- **术语速查**：领域与工程术语定义见 [GLOSSARY.md](GLOSSARY.md)（纪律与约束以本文件为准）。

## 常用命令与验证闸门

运行要求：**Node ≥ 22.18**，无构建步骤（原生类型擦除 + `module.registerHooks` 解析钩子）。完整命令列表以 `package.json` 与 `node scripts/purple-star.ts <cmd> --help` 为准。

```bash
# CLI 主力入口（参数细则见 references/options.md 或 --help）
node scripts/purple-star.ts astrology 2011-06-24 07:45 男 杭州
node scripts/purple-star.ts astrology --date 2011-06-24 --time 07:45 --city 杭州 --gender male --pattern --mutagen --decadal
node scripts/purple-star.ts synastry --charts /tmp/a.json,/tmp/b.json
node scripts/purple-star.ts knowledge --search 机月同梁          # --source: books(默认) / stars / tianji

# 验证闸门（退出码直接取命令本身，不接管道）
node scripts/purple-star.ts selftest   # 逻辑自洽：排盘 / 古籍 / 合盘三段合一（项数首行自报）
npm test                               # 基准回归 + 仓库守卫（层表与效力边界见 test/README.md）
npm run typecheck                      # 类型自洽：必须 0 错误（禁止用 any / @ts-ignore 绕过）
npm run lint                           # ESLint 风格检查
npm run code-style:ratio               # 手写 .ts 注释内容占比检查（上限见 code-style spec）
npm run review                         # 综合评审闸门（评审标准见 docs/reviews/code-review-20261012.md）
npm run pack                           # 打可复现 zip 到 dist/ 并自动解压跑 selftest
```

闸门分工互不替代：

- 改排盘内核或升级 `iztro` 后，**必跑 `selftest` + `npm test` + `typecheck`**；改过 `.ts` 类型标注必跑 `typecheck`。
- 验收只确认「没红」，评审标准与分档见 [docs/reviews/code-review-20261012.md](docs/reviews/code-review-20261012.md)；机器已守卫的项人审不重复查，人审聚焦语义、抽象边界、常量单一角色、期望值是否来自独立路径与引文溯源。
- **本机 shell 陷阱**：`ls` 是 `eza --git-ignore` 别名，会隐藏被 `.gitignore` 忽略的目录（如 `db/`、`.wenmo-oracle/`）；核查忽略路径一律用 `find` / `stat` / `du`。

## 架构与模块指针

### 顶层目录

| 目录 | 职责 | git | 分发件 |
| --- | --- | --- | --- |
| `SKILL.md` / `package.json` / `references/` / `scripts/` | skill 运行本体（唯一进入分发 zip 的四项） | 是 | 是 |
| `test/` | 多层基准回归与仓库守卫，详见 [test/README.md](test/README.md) | 是 | 否 |
| `docs/` | 仓库级文档（`user-guide/`、`code/`、`manual/`、`plans/`、`reviews/`、`wenmo/`、`勘误.md`），详见 [docs/README.md](docs/README.md) | 是 | 否 |
| `tools/` | 开发工具（`pack`、`review-gate`、`code-style/`、`db/`、`corpus/`、`notes/`、`wenmo-oracle/` 等），纳入 typecheck 与 lint | 是 | 否 |
| `openspec/` | OpenSpec 规范（`specs/`）与变更（`changes/`） | 是 | 否 |
| `db/` | 基准语料：仅 `dataset/{MANIFEST.json,samples.parquet,palaces.parquet}` 入 git，其余（`ziwei.duckdb`、`wenmo-dataset/` 等）在 `.gitignore` | 部分 | 否 |
| `notes/` | Obsidian 知识库产物（`npm run notes:export` 生成，可随时重建） | 否 | 否 |

### `scripts/` 模块布局与按需指针

改动任意模块前，先打开 [docs/code/README.md](docs/code/README.md) 对应的设计篇（改模块设计须先同步文档）：

- **引导层**（`purple-star.ts`、`boot-hooks.ts` → [docs/code/boot-layer.md](docs/code/boot-layer.md)）：
  - `pickRoot` 按 `ZIWEI_ROOT` → 脚本所在目录（`scripts/`）定位内核根（CLI 与 `test/lib/loader.ts` 共用机制，失败策略各异）。
  - **引导层铁律**：`purple-star.ts` 除 `node:` 内置与 `boot-hooks.ts` 外禁止任何普通静态 import（仅允许 `import type`），值全部经 `await load<>("@/...")` 加载并收进 `LOADED` 做全量导出非空自检。
  - 钩子对 `@/` 与 `.` 相对说明符必须保持一致的候选序（`.ts` 优先于 `/index.ts`），由 `test/repo.test.ts` 钉死。
- **CLI 层**（`cli/` → [docs/code/cli-args.md](docs/code/cli-args.md)、[docs/code/cli-commands.md](docs/code/cli-commands.md)）：
  - 单向依赖无环：`args/`、`birth/`、`chart/` ← `commands/` + `knowledge/`（与 `commands/` 平级）· `host/` · `selftest/`。
  - `cli/args/table.ts` 是参数面与归属（`cmds`/`global`）的唯一声明源；`parse.ts` 以 `util.parseArgs` tokens 为底座，负责未知参数中文报错与近邻建议、别名归一、重复参数报错与贪婪取值。
- **排盘内核**（`scripts/` 根：`algorithm.ts`、`mutagen.ts`、`patterns/`、`data/`、`wenmo-brightness.ts`、`palace-relations.ts`、`types.ts` → [docs/code/chart-kernel.md](docs/code/chart-kernel.md)）：
  - 提取自上游 `ziwei-master` 后在本仓独立演化；排盘内核内部一律相对路径 import（`@/` 仅用于 `cli/`、引导层及 `corpus/`/`synastry/` 引用内核时）。
- **文墨独立复刻引擎**（`scripts/wenmo-pan/` + 预言机对拍 `tools/wenmo-oracle/`）：文墨天机 PC 2.0.15 排盘引擎与查表复刻，与现行 `iztro` 内核独立并存。
- **知识与扩展域**：`analysis/`（主题论断）、`corpus/`（三部古籍 + `data/tianji.ts` 天纪判语 + `annotations.ts` + `citation-core.ts`）、`knowledge/`（KnowledgeSource 清单注册表）、`school/`（SchoolAdapter 与三合派守卫，引用内核表不持副本）、`synastry/`（合盘断语与 `chart-view.ts` 消费契约，合盘不排盘，只消费 `astrology --json`）。

### 分发与跨形态纪律

- **不拍平 `scripts/`**：内核定位走 `ctx.root`（`= scripts/`），拍平收益为零且会破坏 `load<>("@/...")` 字符串字面量。定位包内文件一律走 `ctx.root`，禁止写死 `..` 目录层级。
- **可复现打包**：`tools/pack.ts` 为零外部依赖的固定时间戳 ZIP 写入器，顶层目录名须与 frontmatter `name`（`purplestar-astrology`）一致；改打包逻辑后须另用 `unzip -t` 或 Python `zipfile` 交叉校验。
- **仓库专属断言显式跳过**：依赖 `AGENTS.md` / `test/` / `docs/` / `db/` 的断言须走 `kit.skipUnlessRepo`（判据 = 包根是否存在 `AGENTS.md`），报告标 `⏭`；仓库态须 0 跳过（`test/repo.test.ts` 反恒真断言钉住）。

### 刻意设计（勿当 bug 改动）

- **晚子时（23:00–23:59）**：默认与 `--late-zi` 排出两张不同盘，`astrology` 自动输出两盘对照。
- **`--yearly` 是流年非出生年**：出生日期只走 `--date` / `--lunar`。
- **`chart.palaces` 按地支序排列**：`branch` 实测为 `2,3,…,11,0,1`（寅起），展示或比对时按 `branch` 建索引。
- **真太阳时**：默认只做经度校正 `(经度−120)×4`，加 `--eot` 才计入均时差；跨午夜经 `calcTrueSolar` 的 `dayOffset` 调用 `shiftDate` 单点联动日期。
- **参数约定**：`OPTION_GROUPS` 写 kebab-case、经 `camelKey()` 转为 camelCase 键名；参数不设默认值，未传即 `undefined`；`cmds`/`global` 只控制 help 投影，不做命令级硬校验。

## 体系口径：文墨排盘 + 倪师论断

排盘与运限四化以文墨天机为准（亮度走文墨 SB 表覆写，运限四化含大限宫干层），论断框架严格按倪海厦《天纪》三合派。以下飞星派工具**禁用**：

- **宫干自化**：`algorithm.ts` 不填充 `Palace.selfMutagen`。
- **来因宫**：相关函数已删除，全仓零调用。

`mutagen.ts` 导出六层四化（生年 / 大限宫干 `getDaXianMutagen` / 流年 / 流月 / 流日 `getDailyMutagen` / 流时 `getHourlyMutagen`）。`types.ts` 中 `Palace.selfMutagen` 与 `SelfMutagenMark` / `DecadalMutagen` 是**刻意保留的绊线字段**（`Decadal` 不加字段），供断言盯防回填；改动或删除前先读 [docs/code/chart-kernel.md](docs/code/chart-kernel.md)「绊线字段」。

## 项目约束（不可动）

本节约束读代码看不出来，为已定决策（ADR / 评审），`openspec/config.yaml` 以本节为单一真相源。

### 变更流程

- **修改代码必须走 OpenSpec**：凡涉及代码改动，一律按文首「强制工作流」先提案、校验、再实现并归档，不跳过流程直接改代码。

### 失败可见性

- 参与判定链的输入（性别、日期、`--monthly` 裸开关等）、独占分支冲突、未知参数与重复参数一律「报错 + 指路」，严禁兜底默认值或静默忽略无效输入。

### 虚岁与起运

- 年龄一律**虚岁**（以农历正月初一为界），不换算成周岁；`currentDecadalIndex === -1` 表示尚未起运，属正常，不得硬套大限。

### 分层红线（ADR-003）

- 排盘内核（`algorithm.ts`、`mutagen.ts`、`patterns/`、`data/`、`wenmo-brightness.ts`）与知识内容（`analysis/`、`corpus/`、`synastry/`）严格分层。插件层禁止反向依赖 `cli/`、禁止修改内核模块状态（唯一豁免：`corpus/` 与 `synastry/` 的 `*/selftest-asserts.ts` 受限导入，由层 6 守卫钉住）。
- 新增知识内容不得触碰排盘内核与 CLI 分发，也不因此重跑内核回归。
- 轻路径纪律：重语料（`tianji`）只能在 `search` 体内 `await import`，注册表静态 import 必须轻；`help` / 未知命令路径不得触发 `iztro` 加载（`command-meta` 禁 import 命令实现与内核）。

### 注册表纪律（ADR-002）

- 插件一律**清单注册**（`registry.ts` 显式 import），不做文件系统自动发现；新增插件 = 写文件 + 加一行注册，漏注册由 typecheck 兜底。

### 冻结内核契约

- `test/kernel-contract.test.ts` 冻结内核对外形状。改动内核导出即破坏契约，必须显式说明并同步该测试，不得顺手改断言迁就实现。

### 键域口径

- `analysis/` 按宫名索引的数据表一律使用**展开形**宫名键，与 `PALACE_NAMES_ORDER` 同域（带「宫」字，第 8 宫为「交友宫」，非 iztro 旧名「仆役宫」）；紧凑形仅作归一中间量。
- 十四主星名以 `scripts/data/stars.ts` 为唯一真相源；消费点不得用 `?? ""` 掩盖键域 miss（由 `test/invariants.test.ts` 拦截）。

### 引文纪律

- 凡出现倪师 / 倪海厦署名的引号句，必须在 `analysis/grades.ts` 登记档位，否则 `npm test` 引文守卫变红；占位或自撰内容绝不可挂名引语。
- 守卫（`test/lib/citation-guard.ts`）同时扫描 `.ts` 与手写 `.md`（仅排除生成导出 `docs/manual/`），比对核心共用 `corpus/citation-core.ts`。

### 代码风格、注释与润色

细则与单一登记阈值以 [openspec/specs/code-style/spec.md](openspec/specs/code-style/spec.md) 为准：

- **全仓禁用 emoji**：受版本控制文本、注释与运行时输出严禁出现 emoji（`Emoji_Presentation` 与 `U+FE0F`），由 `test/emoji.test.ts` 守卫。
- **注释四层形态**：非生成物 `.ts` 须备文件头 `@file`、导出符号紧邻 `/** */`、函数 `@param <名> - <说明>`（单参数亦标）与 `@returns`（仅确有 `throw` 时标 `@throws`）、结构体整体与字段注释（写明取值范围、单位与口径，不套用 `@param`/`@returns`）。保留既有有效标签，只写可确认的事实；普通 `//`、`/* */` 与工具指令不强转。
- **注释占比上限**：手写 `.ts` 注释内容（字符）占比不得超过 **31%**（去语法标记与空白，全仓无豁免），由 `npm run code-style:ratio` 度量。新改文件须达标；存量超标随改动收敛，优先把长 `@remarks` 外置 `docs/code/`。
- **行文润色**：成段中文注释与仓库级中文分析文档（`docs/code/`、`docs/reviews/`、`docs/plans/`、OpenSpec proposal / design 散文）成稿须经 `humanizer-zh` 技能润色；引语、代码块、术语口径原样，**引文纪律优先于润色**。

### 缓存

- 改排盘内核输出结构或升级 `iztro` 必须递增 `CACHE_VERSION`。
- 回归链路**显式禁缓存**：进程内走 `setCacheBypassAll`，子进程排盘探针带 `--no-cache`，零环境变量注入；外壳残留的 `ZIWEI_NO_CACHE` / `ZIWEI_TEST_YEAR` 在回归入口当场报错。
- 缓存仅作性能优化，读失败降级现排、写失败不阻断排盘。

### 最小 diff、生成物与同步

- 只格式化本次新增/改动行，不整跑 `npm run format` 制造排版噪声。
- 生成物不手改、改生成器再重导（`scripts/data/wenmo-tables.ts`、`scripts/corpus/data/tianji.ts`、`docs/manual/`、`cli-samples` 产物）。
- 「重构不改行为」任务必须先取基线并验收逐字节 diff=0。
- 改 CLI 参数或输出格式须同步 `SKILL.md`、`references/` 与 `docs/user-guide/`；**计数类事实（断言数、测试层数、打包条目数）一律不写死**，能自报的自报、能派生的派生。

### 依赖锁定与升级

- `package.json` 精确锁定 `iztro` 与 `lunar-typescript` 版本（`package-lock.json` 已在 `.gitignore`）。升级 `iztro` 禁止 `npm install iztro@latest`（会改写 pin）；升级与基准重建流程（`build-duckdb` → 指纹重登记 → `build-fixtures`）见 [test/README.md](test/README.md)。

### 抽象与验证闸门

- 重构与新抽象须过三问：**deletion test**（是复杂度集中还是搬家）、**接缝判据**（新增实现 = 一文件 + 一行注册）、**常量单一角色**（不身兼两职）。
- 新增 `test/*.test.ts` 须同时登记 [test/README.md](test/README.md) 层表与 `test/lib/run.ts` 的 `LAYERS`。
- 内容扩展型改动不得引起内核层测试项数变动；项数变动先排查越界。

## 多根工作区、数据血统与记忆隔离

本仓是宿主六仓多根工作区中唯一的**产品仓**，其余五仓提供知识与数据：

- **知识链**：`purplestar-voice`（课程转写与纠错）→ `nihai-tianji-corpus`（CC BY-NC-SA 4.0）→ `tools/corpus/import-tianji.ts`（仅导紫微五册）→ `corpus/data/tianji.ts`（生成快照，勿手改）→ `knowledge/sources/tianji.ts` 懒加载检索；引文防回流核对源在 `ziwei-samples-toolkit/corpus/annotations.json`。
- **基准数据链**：`ziwei-doushu` → `ziwei-samples-toolkit`（CC BY 4.0，674,976 条 / 1950–2026）→ `purplestar-db-slim`；现行 `db/dataset/` 由本仓 v4 管线直生成。
- **许可双轨**：数据集走 CC BY 4.0，语料走 CC BY-NC-SA 4.0，新引内容先对号入座。
- **记忆隔离**：
  - `long-memory` 存取本仓经验/决策时必须带 `user_id: "purplestar"`（wiki 项目用 `wikinotes`，勿混）。
  - `qdrant` 本仓集合为 `purplestar`（由上级 `../.zcode/config.json` 配置；容器无持久卷，重启后按命名向量 `fast-jina-embeddings-v2-base-zh` / 768 Cosine 重建）。
