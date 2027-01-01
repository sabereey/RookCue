import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { GrowthRepository, PersonalRepository, ProjectRepository, resolvePaths } from "../../src/index.js";

const lesson = "并发覆盖 / lost updates — Compare the version and write in one atomic operation (compareAndSet).";
const boundary = "Only for multiple writers editing the same versioned record with conditional write support.";
const source = "Synthetic stock test, two clients read version 4. The second update overwrote the first without a condition and changed zero rows with one.";

export function stockTest() {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("CREATE TABLE stock (id INTEGER PRIMARY KEY, qty INTEGER, version INTEGER)");
    function pair(guarded: boolean) {
      db.exec("DELETE FROM stock; INSERT INTO stock VALUES(1,10,4)");
      const read = db.prepare("SELECT version FROM stock WHERE id=1");
      const versions = [read.get()!.version!, read.get()!.version!];
      const save = db.prepare("UPDATE stock SET qty=?, version=version+1 WHERE id=1" + (guarded ? " AND version=?" : ""));
      const writes = versions.map((v, i) => (guarded ? save.run(11+i, v) : save.run(11+i)).changes);
      assert.equal(db.prepare("SELECT qty FROM stock").get()!.qty, guarded ? 11 : 12);
      return writes;
    }
    return { unguarded: pair(false), conditional: pair(true) };
  } finally { db.close(); }
}

export async function seedStock(root: string, obsolete: boolean) {
  // A synthetic legacy fixture. Never create a human response or approval receipt.
  const paths = resolvePaths(join(root, "stock"), join(root, "personal"));
  const project = new ProjectRepository(paths);
  const at = new Date().toISOString();
  await project.saveTask({ id: "stock", title: "Stock fixture", goal: "Check two updates",
    status: "completed", startedAt: at, completedAt: at });
  await project.appendEvent({ id: "stock-check", type: "test-result", taskId: "stock", summary: source, evidence: [], at });
  const evidence = [{ kind: "event" as const, id: "stock-check" }];
  const personal = new PersonalRepository(paths);
  // Synthetic archive metadata only. The target remains untouched until explicitly initialized.
  await project.saveReview({ id: "fixture", taskId: "stock", level: "quick", selectedBy: "human",
    status: "completed", phase: "complete", startedAt: at, completedAt: at, entries: [] });
  const archive = new GrowthRepository(project, personal, { clock: () => new Date(), id: randomUUID });
  const { captured } = await archive.capture();
  assert.equal(captured.length, 1);
  await personal.saveConcept({
    id: "stock-fixture", ordinal: 1, taskId: "stock", reviewId: "fixture", reviewedAt: at,
    principle: lesson, boundary, evidence, confidence: 0.8, history: [], status: obsolete ? "obsolete" : "approved",
    provenance: { taskId: "stock", reviewId: "fixture", candidateId: "stock-fixture",
      sourceProject: join(root, "stock"), sourceSummary: source, evidenceRefs: evidence },
  });
}
