import { spawnSync } from "node:child_process";
import { readdir } from "node:fs/promises";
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
