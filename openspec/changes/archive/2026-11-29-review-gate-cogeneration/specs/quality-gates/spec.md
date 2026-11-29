# Spec Delta

## ADDED Requirements

### Requirement: 生成物同 co-change 识别

review 闸门 SHALL 区分「手改生成产物」与「改生成器后重导」：生成物在改动清单中且状态为修改时，闸门 SHALL 查产物到生成器的映射；映射不存在或生成器未改时 SHALL 维持阻断，生成器同改且漂移探针通过时 SHALL 降级为提示、不阻断，生成器同改但漂移探针失败时 SHALL 维持阻断。映射 SHALL 与生成物托管清单同源维护，不得另写第二份。

#### Scenario: 手改产物不改生成器

- **WHEN** 生成物在改动清单中、对应生成器未改
- **THEN** review gate 报阻断，指出应改生成器或数据源

#### Scenario: 生成器同改且重导一致

- **WHEN** 生成物与生成器同在改动清单，且漂移探针零退出
- **THEN** review gate 不报阻断，仅输出提示说明已重导

#### Scenario: 生成器同改但重导未做

- **WHEN** 生成物与生成器同在改动清单，但漂移探针非零退出
- **THEN** review gate 报阻断，指出重导未做

#### Scenario: 无映射的生成物

- **WHEN** 生成物无对应生成器映射（notes 分区、tianji 等）
- **THEN** review gate 维持现行一律阻断

#### Scenario: 反向注入

- **WHEN** 临时构造上述情形的改动清单喂给判定逻辑
- **THEN** 三种情形分别得到阻断、提示、阻断，恢复后原判定不变
