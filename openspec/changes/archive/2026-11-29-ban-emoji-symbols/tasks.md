# Tasks

## 1. 守卫先行

- [x] 1.1 新增 emoji 扫描测试层，覆盖 `scripts/` `test/` `tools/` `docs/` `openspec/` `references/` 与仓库根 Markdown，用 Unicode 属性识别 emoji；完成判据：新增测试文件并登记 `test/lib/run.ts` 的 `LAYERS` 与 `test/README.md` 层表，此时因存量命中而报红
- [x] 1.2 写守卫的正向与反向注入验证；完成判据：临时注入一个 emoji 时守卫报红、恢复后通过，项数由报告自报

## 2. 运行时输出与数据替换

- [x] 2.1 把 selftest 的通过/失败/跳过标记改为 ASCII 文字，同步断言；完成判据：`node scripts/purple-star.ts selftest` 全过且输出零 emoji
- [x] 2.2 把 review-gate 的机检分档改为文字级别，同步其断言；完成判据：`npm run review` 全过且输出零 emoji
- [x] 2.3 把分析数据表的颜色与状态键改为文字键，同步消费点与市场断言；完成判据：`npm test` 全过且输出零 emoji
- [x] 2.4 把工具脚本的警告与进度标记改为 ASCII，同步样例文档；完成判据：`npm run cli-samples` 等价性检查全过，样例文档零 emoji

## 3. 注释与文档清理

- [x] 3.1 清除 `scripts/` `test/` `tools/` 注释中的 emoji 前缀；完成判据：守卫对应目录零命中，`npm run typecheck` 0 错误
- [x] 3.2 清除 `docs/` `openspec/` `references/` 与仓库根 Markdown 中的 emoji 标记（含归档 change 工件）；完成判据：守卫对应目录零命中，`markdownlint-cli2 "**/*.md"` 0 告警、`openspec validate --all` 零警告

## 4. 生成物重导

- [x] 4.1 改生成器的 emoji 输出为 ASCII 并重导 `docs/manual/`；完成判据：重导后产物零 emoji、`npm run manual:check` 对拍绿，禁止直接改产物

## 5. 集成验证

- [x] 5.1 三件套复验；完成判据：`npm run typecheck` 0 错误、`selftest` 全过、`npm test` 全过
- [x] 5.2 守卫与格式闸门全仓复跑；完成判据：emoji 守卫零命中、markdownlint 0 告警、`openspec validate --all` 零警告

## Workflow follow-up

- 评审通过后归档该 change，把新 requirement 折回 `openspec/specs/code-style/spec.md`。
- 归档后跑 `openspec validate --all` 确认零警告。
