import { execFile } from "node:child_process";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { expect, it } from "vitest";

const exec = promisify(execFile);

it("offers a quick review once across processes after an opted-in task closes with evidence", async () => {
  const root = await mkdtemp(join(tmpdir(), "rookcue-background-review-"));
  const project = join(root, "project");
  const otherProject = join(root, "other-project");
  const personal = join(root, "personal");
  const run = async (args: string[], selectedProject = project) => {
    const { stdout } = await exec(process.execPath, [
      "dist/src/cli.js", ...args, "--project", selectedProject, "--json",
    ], { env: { ...process.env, GROWTH_MEMORY_HOME: personal } });
    const envelope = JSON.parse(stdout);
    expect(envelope.ok).toBe(true);
    return envelope.data;
  };
  const recording = (mode: string) => ["project", "recording", mode];
  const start = (title: string) => run(["task", "start", "--title", title, "--goal", title]);
  const complete = (id: string) => run(["task", "complete", "--task", id, "--summary", "Verified outcome"]);
  const evidence = (id: string) => run(["task", "event", "--task", id, "--type", "test-result", "--summary", "A stale worker could overwrite fresh output until the save checked its revision", "--evidence", `task:${id}`]);

  const explain = () => run(["status", "--explain"]);
  try {
    expect((await explain()).explanation).toMatchObject({ lifecycle: "none", nextAction: "none", rule: "absent", activation: "unknown" });
    expect(await readdir(root)).toEqual([]);
    expect(await run(recording("status"))).toMatchObject({ enabled: false });
    expect(await run(recording("disable"))).toMatchObject({ enabled: false });
    expect(await readdir(root)).toEqual([]);
    expect(await run(recording("enable"))).toMatchObject({ enabled: true });
    const policy = await run(recording("status"));
    expect(await run(recording("enable"))).toEqual(policy);
    expect(await run(recording("status"), otherProject)).toMatchObject({ enabled: false });

    const task = await start("Prevent stale writes");
    const event = await evidence(task.id);
    const invitation = (id = task.id, eventId = event.id, reason = "Compare the saved revision before overwriting another worker's output") => [
      "review", "invite", "--task", id, ...(eventId ? ["--event", eventId] : []), ...(reason ? ["--reason", reason] : []),
    ];
    await run(["task", "checkpoint", "--task", task.id, "--reason", "manual", "--snapshot", JSON.stringify({ handoff: {
      version: 1, state: "awaiting-user", goal: "Prevent stale writes", scope: "Verify the revision check",
      summary: "Ready for acceptance", nextStep: "Wait for acceptance", pendingDecision: "Accept the fix",
      completedWork: [], artifacts: [], constraints: [], requiredTools: [],
    } })]);
    expect(await run(invitation())).toMatchObject({ invited: false, reason: "task-open" });
    expect((await explain()).explanation).toMatchObject({ lifecycle: "active", nextAction: "await-user", invitation: "task-open" });
    await complete(task.id);
    expect((await explain()).explanation).toMatchObject({ lifecycle: "completed", nextAction: "none", invitation: "needs-lesson-check" });
    expect(await run(invitation(task.id, "", ""))).toMatchObject({ invited: false, reason: "no-lesson" });
    expect(await run(invitation(task.id, "unknown-event"))).toMatchObject({ invited: false, reason: "no-lesson" });
    const routineEvent = await run(["task", "event", "--task", task.id, "--type", "task-completed", "--summary", "Routine completion", "--evidence", `task:${task.id}`]);
    expect(await run(invitation(task.id, routineEvent.id))).toMatchObject({ invited: false, reason: "no-lesson" });
    const results = await Promise.all([run(invitation()), run(invitation())]);
    expect(results.filter(result => result.invited)).toEqual([
      expect.objectContaining({ invited: true, taskId: task.id, level: "quick", evidence: { kind: "event", id: event.id } }),
    ]);
    expect(results.find(result => !result.invited)).toMatchObject({ reason: "already-invited" });
    expect(await run(invitation())).toMatchObject({ invited: false, reason: "already-invited" });
    expect((await explain()).explanation).toMatchObject({ invitation: "already-invited", lastClaimTaskId: task.id });
    expect(await run(["status"])).not.toHaveProperty("explanation");
    expect(await run(["status"])).toMatchObject({ latestReview: null });
    expect(await readdir(root)).toEqual(["project"]);

    const reviewed = await start("Previously reviewed work");
    const reviewedEvent = await evidence(reviewed.id);
    await complete(reviewed.id);
    expect(await run(invitation(reviewed.id))).toMatchObject({ invited: false, reason: "no-lesson" });
    await run(["review", "start", "--level", "quick", "--task", reviewed.id]);
    expect(await run(invitation(reviewed.id, reviewedEvent.id))).toMatchObject({ invited: false, reason: "already-reviewed" });

    const optedOut = await start("Opt out before completion");
    const optedOutEvent = await evidence(optedOut.id);
    expect(await run(recording("disable"))).toMatchObject({ enabled: false });
    await complete(optedOut.id);
    expect(await run(invitation(optedOut.id, optedOutEvent.id))).toMatchObject({ invited: false, reason: "disabled" });
    await run(recording("enable"));
    expect(await run(invitation(optedOut.id, optedOutEvent.id))).toMatchObject({ invited: false, reason: "before-opt-in" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}, 30000);
