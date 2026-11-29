# Tasks

## 1. 映射与判定

- [x] 1.1 在 `tools/db/managed-paths.ts` 增加产物到生成器的映射，与现有清单同源；完成判据：映射项与 `MANUAL_MANAGED_PATHS` / `TIANJI_MANAGED_PATHS` 等清单逐项对应、`npm run typecheck` 0 错误
- [x] 1.2 review gate 的生成文件 M 判定改为三分支（生成器未改阻断 / 同改且探针绿提示 / 同改探针红阻断），无映射维持阻断；完成判据：`npm run review` 对构造的三类改动清单分别输出预期分级

## 2. 反向注入

- [x] 2.1 写构造测试：手改产物不改生成器仍报红、生成器同改且重导绿放行、生成器同改但重导红报红、无映射生成物仍阻断；完成判据：四条断言全过，任一分支反转为预期外即失败

## 3. 集成验证

- [x] 3.1 三件套复验；完成判据：`npm run typecheck` 0 错误、`selftest` 全过、`npm test` 全过
- [x] 3.2 真实场景复验；完成判据：对 `ban-emoji-symbols` 的改动清单跑 `npm run review`，两个生成文件阻断项降为提示，手改产物的反向注入仍报阻断

## Workflow follow-up

- 评审通过后归档该 change，把新 requirement 折回 `openspec/specs/quality-gates/spec.md`。
- 归档后跑 `openspec validate --all` 确认零警告。
