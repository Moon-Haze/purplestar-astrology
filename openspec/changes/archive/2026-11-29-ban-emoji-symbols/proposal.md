# Proposal

## Why

仓库里仍有 122 处 emoji 字符散在 36 个文件：注释与文档里的 `⚠` / `NG` 前缀刚清过一轮，运行时输出、诊断标记和分析数据里还留着 `OK` / `NG` / `BLOCK` / `WARN` / `PASS` 等符号。这类字符在不同终端与字体下渲染不一致，也让按纯文本对拍的回归断言多一层不确定性。本 change 把「不用 emoji」定为全仓统一纪律，一次清干净并钉上守卫。

## What Changes

- **BREAKING**：全仓源码、文档、运行时输出与分析数据中不再出现 emoji 字符，改用纯 ASCII 文字标记（如 `OK` / `NG` / `WARN` / `DONE` / `SKIP`）。
- CLI 输出契约随之变化：`selftest` 的通过/失败标记、报告分级标注、`review-gate` 机检分档、`analysis/data.ts` 颜色键全部改为文字等价物；下游按 emoji 字面量匹配的断言同步改。
- 新增机器守卫：扫描仓库全部文本文件，命中 emoji 即报错；守卫本身配正向与反向注入验证，防止恒真。
- 同步受影响的断言、样例（`docs/cli-samples.md`）与文档。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

- `code-style`: 新增「禁用 emoji 符号」requirement，规定全仓文本（源码注释、文档、运行时输出、数据）一律不用 emoji，并给出守卫判据与度量口径。

## Impact

- 代码面：实测 36 个文件含 emoji，重点在 `scripts/cli/selftest/index.ts`、`scripts/analysis/data.ts`、`tools/review-gate.ts`、`tools/cli-samples.ts`、`test/lib/run.ts`、`test/tools/`、`docs/cli-samples.md`。
- 输出契约：CLI 的通过/失败/警告标记、报告分级、review-gate 分档——按旧字面量匹配的断言与样例需同步更新。
- 依赖：不新增依赖；守卫沿用仓内既有扫描设施或 markdownlint 配置。
- 验证义务：属输出契约与内核周边改动，走 `typecheck` + `selftest` + `npm test` 三件套，另加新守卫的反向注入验证。

不做什么：

- 不动排盘算法、四化表、亮度表与体系立场（文墨排盘 + 倪师三合派口径不变）。
- 不改 emoji 之外的标点、术语和行文风格；替代词保持原语义。
- 不手改 `docs/manual/` 等生成物，走「改生成器重导」。

被否决的备选方案：

- 只清注释与文档、保留运行时输出与数据里的 emoji：用户明确要求全仓统一；部分清理会留下两套口径，守卫无法一刀切。
- 只约束新增/修改的文本、存量豁免：122 处存量会变成长期例外，守卫给不出确定性结论，与「失败可见性」纪律冲突。
