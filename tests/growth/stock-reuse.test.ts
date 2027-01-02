import { expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { seedStock, stockTest } from "../fixtures/stock.js";
import { randomUUID } from "node:crypto";
import { GrowthRepository, ProjectService, PersonalRepository, ProjectRepository, resolvePaths } from "../../src/index.js";
import { ReuseService } from "../../src/reuse/service.js";

it("isolates approved, retired and absent lessons without enabling target tracking", async () => {
  const parent = await mkdtemp(join(tmpdir(), "rookcue-stock-"));
  try {
    expect(stockTest()).toEqual({ unguarded: [1, 1], conditional: [1, 0] });
    for (const status of ["approved", "obsolete", "absent"]) {
      const root = join(parent, status);
      if (status !== "absent") await seedStock(root, status === "obsolete");
      const paths = resolvePaths(join(root, "project"), join(root, "personal"));
      const project = new ProjectRepository(paths);
      const personal = new PersonalRepository(paths);
      const lessons = await personal.listConcepts();
      expect(lessons.map(item => item.status)).toEqual(status === "absent" ? [] : [status]);
      expect(await project.readEvents()).toEqual([]);
      expect(await project.readReuseTracking()).toEqual({ enabled: false });
      expect((await personal.readCapabilities()).records).toEqual([]);
    }
  } finally { await rm(parent, { recursive: true, force: true }); }
});

it("can verify the stock origin after a permitted capture without pre-initializing the target", async () => {
  const parent = await mkdtemp(join(tmpdir(), "rookcue-origin-test-"));
  try {
    const root = parent;
    await seedStock(root, false);
    const paths = resolvePaths(join(root, "project"), join(root, "personal"));
    const project = new ProjectRepository(paths);
    const personal = new PersonalRepository(paths);
    const options = { clock: () => new Date(), id: () => randomUUID() };
    const growth = new GrowthRepository(project, personal, options);
    const reuse = new ReuseService(project, personal, options);
    const tasks = new ProjectService(project, options);
    const before = await growth.readSnapshot();
    expect(before.sourceId).toBeUndefined();
    expect(before.decisionReceipts).toEqual([]);
    expect(before.observations).toEqual([]);
    const { id: taskId } = await tasks.startTask({ title: "Synthetic draft", goal: "Check fixture linkage" });
    await reuse.tracking("enable");
    const { conceptId, revision } = await reuse.inspect("stock-fixture");
    const base = { taskId, conceptId, revision };
    const match = await reuse.record({ ...base, operationId: "get", stage: "retrieved" });
    const action = await tasks.recordEvent({ taskId, type: "lesson-check", summary: "Synthetic check", evidence: [] });
    const use = await reuse.record({ ...base, operationId: "use", stage: "applied",
      previousId: match.id, actionEventId: action.id });
    const result = await tasks.recordEvent({ taskId, type: "test-result", summary: "Synthetic result", evidence: [] });
    await reuse.record({ ...base, operationId: "verify", stage: "verified", previousId: use.id,
      resultEventId: result.id, outcome: "helped" });
    expect(await reuse.summary()).toMatchObject({ verified: 1, originUnknown: 1, crossProjectVerified: 0 });
    await growth.capture();
    expect(await reuse.summary()).toMatchObject({ verified: 1, originUnknown: 0, crossProjectVerified: 1 });
    const stock = new ProjectRepository(resolvePaths(join(root, "stock"), join(root, "personal")));
    const origin = await new GrowthRepository(stock, personal, options).readSnapshot();
    expect(origin.sourceId).toBeTruthy();
    expect(origin.capturedReviews).toMatchObject([{ sourceId: origin.sourceId, taskId: "stock", reviewId: "fixture" }]);
    expect(origin.observations).toEqual([]);
  } finally { await rm(parent, { recursive: true, force: true }); }
});
