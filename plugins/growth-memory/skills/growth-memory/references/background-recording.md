# Project recording and review invitations

Use the launcher from SKILL.md for the commands below. Carry the same explicit
project and personal roots across sessions and agents. The recording setting is
local to the selected project root, including separate worktrees. It defaults
to disabled. An opt-in request for one task does not change it.

## Enable or disable

“以后在这个项目用 RookCue 静默记录，有可复用的经验再提醒我复盘” explicitly
authorizes this project. Explain the scope briefly and enable it without another
confirmation. For “这个项目以后不用 RookCue 记录” disable it. Use `status` for a
read-only lookup, including when opening a new session. Confirm the result with the
user for explicit enable/disable requests.

```bash
rookcue project recording status --project "$PROJECT_ROOT" --personal "$PERSONAL_ROOT" --json
rookcue project recording enable --project "$PROJECT_ROOT" --personal "$PERSONAL_ROOT" --json
rookcue project recording disable --project "$PROJECT_ROOT" --personal "$PERSONAL_ROOT" --json
```

If the runtime has no `project recording` command, report the need for an update
on an explicit setup request. Do not hand-create the setting file or assume it is
enabled. Do not interrupt ordinary work because an older runtime lacks the command.

For Antigravity, the skill needs a workspace rule to be consulted on ordinary
prompts. On explicit project enable, if Antigravity is the current host or is
connected via the shared installer, copy [the rule template](antigravity-recording-rule.md)
verbatim to `.agents/rules/rookcue-recording.md` in the selected project, creating
it only if absent. Preserve any different existing file and report the conflict.
Keep this local rule out of commits unless requested. A new workspace chat can
load the rule. The rule stays inert when the recording setting is disabled.
For other hosts, an agent that supports persistent project instructions can
use the rule body as project guidance. Shared skill discovery alone does not
guarantee automatic activation on an ordinary prompt.

## During opted-in tasks

Check the setting in the current project. Only `enabled: true` authorizes
background recording for substantive work. A current instruction to skip recording
or review takes precedence. Keep routine recording and automatic lookups quiet.
Skip trivial edits and questions. Use the existing task and checkpoint workflow for
meaningful work. Never close a task that is waiting for acceptance or that the user
asked to leave open.

## At actual completion

Project recording and reuse tracking have separate scopes. An enabled tracking
setting alone does not authorize task recording. Follow the [reuse steps](lookup-and-recovery.md#optional-reuse-tracking)
only within authorized work. A reuse receipt alone cannot justify an invitation.

After `task complete` succeeds on the current task, evaluate whether there is a
specific lesson worth using again, such as a verified fix for a recurring failure
or a decision with a concrete trade-off. If the user declined review, the task was
routine, or you can only offer generic advice, finish the normal response quietly.
Never scan past tasks for unsolicited invitations.

Link the reason to an observed `task event` from this task and use its returned
event ID. Record actual evidence where it happened, such as a `test-result` or
`design-decision`. A task start, completion, or checkpoint alone is insufficient.

```bash
rookcue review invite --project "$PROJECT_ROOT" --personal "$PERSONAL_ROOT" --task "$TASK_ID" --event "$EVENT_ID" --reason "<one concrete, reusable lesson supported by the event>" --json
```

If `ok` and `data.invited` are true, add one short invitation to the normal
completion message. Offer “这次有个值得回顾的判断。快速复盘、自己讲一遍、跳过，你选哪种？”
Do not reveal the answer first. A skip or silence ends the invitation without a
review or grade. For a deep choice get the recommendation and proceed without
asking for the same choice again. Otherwise stay quiet. Do not repeat the
invitation when resuming or switching agents. Do not treat the response from this
command as acceptance of a review. When the user accepts the offered quick review,
follow [review and approval](review-and-approval.md) and use their actual answers.
Show the exact principle, boundary, and evidence before asking whether to save it.

Explicit review requests still follow the manual review flow, including in projects
where background recording is disabled.
