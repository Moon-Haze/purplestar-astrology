# Spec Delta

## ADDED Requirements

### Requirement: 全仓文本禁用 emoji 符号

仓库内受版本控制的文本文件 SHALL NOT 出现 emoji 字符（含 Emoji_Presentation 字符与带变体选择符 U+FE0F 的组合）。范围含源码注释、文档、运行时输出字符串、诊断标记与数据表取值；`docs/manual/` 等生成物同样须无 emoji，但通过改生成器重导达成，不手改产物。

#### Scenario: 源码注释或文档含 emoji

- **WHEN** `scripts/` `test/` `tools/` `docs/` `openspec/` `references/` 或仓库根 Markdown 中出现 emoji
- **THEN** 删除符号或改为纯 ASCII 文字标记，语义不变

#### Scenario: 运行时输出含 emoji

- **WHEN** CLI 输出、日志或诊断标记中出现 emoji（如 selftest 的通过/失败标记）
- **THEN** 改为纯 ASCII 等价词，且所有断言与样例同步更新

#### Scenario: 数据表取值含 emoji

- **WHEN** 源码数据表用 emoji 作颜色或状态键
- **THEN** 改为文字键，消费点与断言同步

#### Scenario: 生成物含 emoji

- **WHEN** 生成物（如 `docs/manual/`）含 emoji
- **THEN** 修改生成器后重导，不手改产物

#### Scenario: 守卫反向注入

- **WHEN** 临时向任一受管文件注入一个 emoji
- **THEN** 守卫报错；恢复后重新通过，证明守卫非恒真
