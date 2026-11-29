# Proposal

## Why

review gate 对 `docs/manual/` 两个生成文件的 M 状态一律 block，即使对应生成器同改、产物已重导、漂移探针 `manual:check` 逐字对拍绿。这不是偶发误报：`ban-emoji-symbols` 实施时生成器 `export-manual.ts` 与产物同改并重导，闸门仍报两个阻断项。规则本意是「别手改产物」，但现行实现分不清「手改产物」和「改生成器后重导」，把合规改动一起拦了。

## What Changes

- 在生成物托管清单的真相源（`tools/db/managed-paths.ts`）增加「产物到生成器」映射，与既有产物清单同源维护，不手抄第二份。
- review gate 遇到生成文件 M 状态时查映射，按三种情形判定：
  - 生成器未改，维持 block。
  - 生成器同改且漂移探针通过，降级为 note，提示已重导、不阻断。
  - 生成器同改但漂移探针失败，维持 block，视为重导未做。
- 无映射的生成物（notes 分区、tianji）保持现行一律 block，不放宽。
- 新增反向注入验证：手改产物不改生成器仍报红、生成器同改且重导绿放行、生成器同改但重导红报红。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

- `quality-gates`: 生成物漂移探针 requirement 增加「生成器同 co-change 识别」行为与三类可验证场景。

## Impact

- 代码面：`tools/db/managed-paths.ts`（映射）、`tools/review-gate.ts`（判定分支）、评审断言（反向注入）。
- 行为面：合规重导不再被误报为阻断；手改产物的阻断保持不变。
- 验证义务：属评审工具行为改动，走 `typecheck` + `selftest` + `npm test` 三件套，另加三类反向注入场景。

不做什么：

- 不改生成物清单的覆盖范围，notes 与 tianji 不放宽。
- 不改漂移探针本体，也不改其不进日常回归的纪律。
- 不改生成器的重导逻辑。

被否决的备选方案：

- 给生成文件加白名单或按目录豁免：会让手改产物也通过，丢掉原本的防线。
- 在 review gate 里另写一份生成器路径列表：与托管清单形成第二份真相源，必然漂移。
