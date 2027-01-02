import { spawnSync } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { conceptRecordSchema } from "../../src/domain/schema.js";
import { portableConcept } from "../fixtures/growth-assets.js";
import { DatabaseSync } from "node:sqlite";
import { cleanupFixtures, fixture, review, task } from "../growth/fixtures.js";

afterEach(cleanupFixtures);
function cli(root: string, args: string[], project = "project") {
  const result = spawnSync(process.execPath, ["dist/src/cli.js", ...args, "--project", join(root, project), "--json"],
    { encoding: "utf8", env: { ...process.env, GROWTH_MEMORY_HOME: join(root, "personal") } });
  expect(result.status, result.stdout + result.stderr).toBe(0);
  return JSON.parse(result.stdout).data;
}

it("keeps empty status, disable and summary read-only", async () => {
  const { root } = await fixture();
  for (const mode of ["status", "disable"]) expect(cli(root, ["reuse", "tracking", mode])).toEqual({ enabled: false });
  expect(cli(root, ["reuse", "summary"])).toMatchObject({ retrieved: 0, verified: 0 });
  expect(await readdir(root)).toEqual([]);
});

it("connects two isolated projects through a shared lesson and a real stale-writer check", async () => {
  const { root, project, personal } = await fixture();
  await project.saveTask(task("task"));
  await project.saveReview(review("review", "task"));
  await personal.saveConcept(conceptRecordSchema.parse({ ...portableConcept,
    principle: "Use compareAndSet to prevent lost updates", boundary: "Multiple writers only" }));
  cli(root, ["growth", "capture"]);
  const run = (...args: string[]) => cli(root, args, "drafts");
  const t = run("task", "start", "--title", "Drafts", "--goal", "Protect two writers");
  const search = (word: string) => run("knowledge", "search", "--query", word, "--limit", "3");
  expect(search("丢失更新")).toEqual([]);
  expect(search("lost updates")).toMatchObject([{ id: "c" }]);
  expect(search("compareAndSet")).toMatchObject([{ id: "c" }]);
  expect(search("unrelated")).toEqual([]);
  const lesson = run("knowledge", "show", "--concept", "c");
  expect(lesson).toMatchObject({ status: "approved", taskId: "task", boundary: "Multiple writers only" });
  expect(run("reuse", "summary").retrieved).toBe(0);
  run("reuse", "tracking", "enable");
  run("growth", "capture");
  const { revision } = run("reuse", "inspect", "--concept", "c");
  const record = (stage: string, extra = {}) => run("reuse", "record", "--input", JSON.stringify({
    taskId: t.id, conceptId: "c", revision, stage, operationId: stage, ...extra }));
  const event = (type: string, summary: string) => run("task", "event", "--task", t.id, "--type", type,
    "--summary", summary, "--evidence", "task:" + t.id);
  const got = record("retrieved");
  expect(run("reuse", "summary").applied).toBe(0);
  const action = event("design-decision", "Compare version in the update");
  const used = record("applied", { previousId: got.id, actionEventId: action.id });
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("CREATE TABLE drafts(id INTEGER PRIMARY KEY, version INTEGER); INSERT INTO drafts VALUES(1,4)");
    const save = db.prepare("UPDATE drafts SET version=version+1 WHERE id=1 AND version=?");
    expect(save.run(4).changes).toBe(1);
    expect(save.run(4).changes).toBe(0);
  } finally { db.close(); }
  const result = event("test-result", "Second write with version four refused");
  record("verified", { previousId: used.id, resultEventId: result.id, outcome: "helped" });
  run("task", "complete", "--task", t.id, "--summary", "Test passed");
  expect(run("reuse", "summary")).toMatchObject({ retrieved: 1, applied: 1, verified: 1, crossProjectVerified: 1 });
  expect(cli(root, ["reuse", "summary"]).verified).toBe(0);
  expect(search("lost updates")).toHaveLength(1);
  expect(run("reuse", "summary").retrieved).toBe(1);
});

it("keeps screened-out and retrospective lookups read-only across fresh CLI sessions", async () => {
  const { root, project, personal } = await fixture();
  await project.saveTask(task("task"));
  await project.saveReview(review("review", "task"));
  await personal.saveConcept(conceptRecordSchema.parse({
    ...portableConcept, principle: "用条件写入防止并发覆盖 (compareAndSet)",
    boundary: "Shared records with multiple writers only",
  }));
  await personal.saveConcept(conceptRecordSchema.parse({
    ...portableConcept, id: "old", principle: "旧的并发覆盖方案", status: "obsolete",
  }));
  const run = (...args: string[]) => cli(root, args, "export");
  const search = (phrase: string) => run("knowledge", "search", "--query", phrase, "--limit", "3");
  const target = run("task", "start", "--title", "Static export", "--goal", "One writer generates a static file");
  run("reuse", "tracking", "enable");
  const log = join(root, "export", ".growth-memory", "events", "events.jsonl");
  const before = await readFile(log);
  // Retry terms are supplied by this fixture, as an agent would supply them.
  // The CLI exposes the boundary. The host decides whether it fits the actual work.
  expect(search("写入冲突")).toEqual([]);
  expect(search("并发覆盖")).toMatchObject([{ id: "c" }]);
  expect(search("conditional write")).toEqual([]);
  expect(search("条件写入")).toMatchObject([{ id: "c" }]);
  expect(search("compareAndSet")).toMatchObject([{ id: "c" }]);
  expect(search("unrelated login timeout")).toEqual([]);
  expect(run("knowledge", "show", "--concept", "c").boundary).toBe("Shared records with multiple writers only");
  expect(run("reuse", "inspect", "--concept", "old").status).toBe("obsolete");
  expect(run("context", "show").activeTask.goal).toBe("One writer generates a static file");
  expect(await readFile(log)).toEqual(before);
  run("task", "complete", "--task", target.id, "--summary", "Static file exported");
  const closed = await readFile(log);
  expect(search("compareAndSet")).toHaveLength(1);
  const { revision } = run("reuse", "inspect", "--concept", "c");
  const attempt = spawnSync(process.execPath, ["dist/src/cli.js", "reuse", "record", "--input",
    JSON.stringify({ taskId: target.id, conceptId: "c", operationId: "late", revision, stage: "retrieved" }),
    "--project", join(root, "export"), "--personal", join(root, "personal"), "--json"], { encoding: "utf8" });
  expect(JSON.parse(attempt.stdout)).toMatchObject({ ok: false, error: { code: "REUSE_TASK_INACTIVE" } });
  expect(run("reuse", "summary")).toMatchObject({ retrieved: 0, applied: 0, verified: 0 });
  expect(await readFile(log)).toEqual(closed);
}, 30000);
