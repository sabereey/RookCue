# Read-only lookup and recovery

Use the launcher from SKILL.md for every `rookcue` command below.

## Find related experience

```bash
rookcue knowledge search --project "$PROJECT_ROOT" --personal "$PERSONAL_ROOT" --query "<specific topic terms>" --limit 3 --json
rookcue knowledge show --project "$PROJECT_ROOT" --personal "$PERSONAL_ROOT" --concept "$CONCEPT_ID" --json
rookcue knowledge provenance --project "$PROJECT_ROOT" --personal "$PERSONAL_ROOT" --concept "$CONCEPT_ID" --json
```

Start with one short, specific phrase from the task, such as a component name,
failure symptom, decision, or code identifier. Search matches literal text.

If no result fits the task, retry with at most two distinct terms in separate
search calls. Use a precise synonym or known code identifier, and the Chinese or
English equivalent when useful, such as `指数退避` or `exponential backoff`.
Try the most specific alternative first. Preserve the component, failure mode,
or action that makes the term relevant. Stop when a result fits or when there is
no meaningful alternative. Avoid generic keywords and queries that combine
multiple alternatives.

Group results by concept ID. Before using a result, read it with `knowledge show`
and require `status: approved`. Check its applicability boundary against the
current task and use `knowledge provenance` if you need to verify its source.
A term match alone is insufficient to recommend an experience.

Show a short principle, why it fits, its limitation and the returned source task
or review. Use provenance when more detail is needed. For automatic task-start
retrieval, no relevant match means no interruption. For an explicit lookup,
report no match without inventing experience. These reads never need `init`.

## Optional reuse tracking

A lookup or recovery request stays read-only. Check `rookcue reuse --help` first.
For an authorized active task, check `rookcue reuse tracking status`. Pass
`--project "$PROJECT_ROOT" --personal "$PERSONAL_ROOT" --json` to every command.
Explain that project readers can see the linked lesson and event IDs. Only an
explicit project opt-in allows `reuse tracking enable`. Honor withdrawal with
`reuse tracking disable`. Leave tracking off by default and respect any refusal.
An older runtime, read-only project, missing tool or absent permission must
never block the work. Do not claim a check ran if it could not run.

1. Before deciding, use `reuse inspect --concept "$CONCEPT_ID"` when available.
   Check the best single match with show and provenance. Skip a needs-approval
   result. Never extend an old approval to changed wording.
   Skip obsolete, unrelated, untraceable or opposite-boundary results, even
   on an exact word match. For two writers, a version check may fit. For
   static single-writer output, stay quiet. Never backfill after a decision.
2. Only when both permissions apply, read `reuse inspect --concept "$CONCEPT_ID"`.
   Stop and screen again if the revision changed during the check.
   For an approved match from another task use `reuse record --input '<JSON>'`
   with taskId, conceptId, revision and a fresh opaque operationId for each
   stage. Retry only the identical payload with the same operationId. Never
   store queries, paths, lesson text or transcripts in IDs.
3. Set stage to `retrieved` for a screened match. After acting, record a
   normal task event of type `design-decision` or `lesson-check`. For stage
   `applied` add previousId from the retrieval receipt and actionEventId from
   that later event in this task. A suggestion alone does not count.
4. Once a later `test-result` or `manual-result` exists in this task, record
   stage `verified` with previousId from the application receipt, resultEventId
   and outcome `helped`, `failed` or `inconclusive` before task completion.
   Stop on a stale or missing source warning. Report uncertainty. A recorded
   association cannot prove prevention, personal mastery or approval.

## Continue previous work

```bash
rookcue context show --project "$PROJECT_ROOT" --json
rookcue status --project "$PROJECT_ROOT" --personal "$PERSONAL_ROOT" --json
```

If supported, `status --explain` separates recording, last invitation claim
and recovery state. A claim cannot prove display or acceptance. Honor an
explicit pause even when the next action says resume. Inspect legacy snapshots
and report blocked tools without retrying unrequested work.

Read `activeTask`, `latestCheckpoint`, `working`, and `latestReview`. Summarize:
task title, observed progress, blocker, next step, and any pending human decision.
Follow [task handoff](task-handoff.md): `active` is a lifecycle value, not proof of
ongoing execution. Prefer the latest checkpoint's execution state and progress
over stale scope text in the task goal. Inspect referenced files and preserve the
recorded executor per step; use unknown for missing attribution. If deliverables
are ready and the task was left open, report the pending acceptance decision.
Reuse the active task ID if it is clearly the requested task. “Continue” authorizes
continuing that identified task; it does not imply artifact acceptance, override
an explicit no-closure/no-review constraint, or grant new knowledge approval.

If no active task or several historical tasks could be meant, read recent
`<project>/.growth-memory/tasks/*.json` with filesystem tools and show only titles,
dates and status. Ask which task the user means. There is no `task resume` or
`task list` command in this runtime: do not invent one. Do not reopen completed
tasks by editing JSON. A follow-up to a completed task needs a new task with the
user's recording authorization; preserve the original evidence.

An interrupted review can be inspected with `review show --review ID --json`;
use `review resume --review ID --json` with the project root only when the user
wants to continue that review. Preserve its current phase and wait for missing
human input. Do not start another review to bypass its gates.

Missing memory means no recorded task to recover. Do not initialize directories
or create a task as a side effect of answering a recovery request.
