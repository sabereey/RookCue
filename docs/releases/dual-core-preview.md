# RookCue dual-core preview · 双核心开发预览

## English

This source preview has no release tag. Probe each command with `--help`. The beta.13 installer remains pinned to the published runtime. For an isolated preview, build this checkout with `npm run build` and use `node dist/src/cli.js` in place of `rookcue`.

| Question | Command | Interpretation |
| --- | --- | --- |
| What needs me? | `status --explain` | An open task can be awaiting a decision. A rule match cannot establish activation. |
| Was a lesson used? | `reuse summary` | A screened match, a recorded action and a later helped result form one verified chain. Failed and inconclusive outcomes stay separate. |
| Did I learn it? | `growth report --dual` | Personal recalls, self-assessments and evidence that can be checked locally appear separately. Unknown evidence stays unknown. |

Tracking starts off. Project readers can see lesson, task and event IDs. Only after explicit consent use `reuse tracking enable`. The project setting in `.growth-memory/reuse-settings.json` grants no task recording or knowledge approval. In authorized work, follow the [stage and retry protocol](../../plugins/growth-memory/skills/growth-memory/references/lookup-and-recovery.md#optional-reuse-tracking). Project events stay outside personal exports.

A changed principle or boundary can produce `needs-approval` in `reuse inspect` even if a historical entry still reads approved. Review and approve a new exact candidate before tracing that change. Practice counts use the date of the exercise. A second rating does not create a second exercise.

For new explainable ratings complete a deep review of the source task with human reconstruction, challenge and transfer. For independent ratings link another task at start with `--concept`, complete it, and supply the person's own reasoning and result via `--rationale`. Historical ratings remain as recorded. No score establishes authorship or learning.

Back up both roots before changing versions. Use `reuse tracking disable` to stop new receipts. Older readers can omit the new payload. Keep old clients read-only and avoid mixed writes. Restore backups to separate directories and verify approvals, checkpoints and event counts before switching. Personal import preview alone cannot restore project evidence.

## 简体中文

此版本尚未打包发布。beta.13 安装器仍指向已发布的运行时。试用源码请先执行 `npm run build`，再用 `node dist/src/cli.js` 替代 `rookcue`，通过各命令的 `--help` 核对支持情况。

| 问题 | 命令 | 如何解读 |
| --- | --- | --- |
| 现在需要我做什么？ | `status --explain` | 任务开着也可能在等验收。规则匹配不能证明宿主已经执行。 |
| 经验真的用上了吗？ | `reuse summary` | 筛选后命中、有行动、后续结果确实有帮助才算一次。失败和未定单列。 |
| 我学会了吗？ | `growth report --dual` | 分别查看本人回忆、自评和能核对的练习证据。缺证时保留未知。 |

跟踪默认关闭。项目读者能看到经验、任务和事件 ID。经明确同意才能使用 `reuse tracking enable`。项目内的 `.growth-memory/reuse-settings.json` 不授予任务记录或知识审批权限。授权任务按[阶段和重试约定](../../plugins/growth-memory/skills/growth-memory/references/lookup-and-recovery.md#optional-reuse-tracking)记录。个人库导出不包含项目事件。

修改原则或适用边界后，即使历史状态显示已批准，`reuse inspect` 也可能返回 `needs-approval`。请重新复盘并批准内容一致的新候选后再跟踪。练习按实际完成时间统计，重复评估同一次练习不重复计数。

新的可解释评级要求对来源任务完成深度复盘，由本人复述、回答追问并举出迁移例子。评估独立应用时，另开任务并在开始时用 `--concept` 关联经验，完成后通过 `--rationale` 提供本人判断和验证结果。历史评级保留。记录完整性不能证明作者身份或学习效果。

升级前备份项目和个人两个目录。执行 `reuse tracking disable` 可停止新增记录。旧端读取可能忽略新字段，旧端仅做只读查询，避免混写。恢复时先还原到独立目录，对照审批、检查点和事件数量后再切换。个人库导入预览无法恢复原项目证据。
