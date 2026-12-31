import { afterEach, expect, it, vi } from "vitest";
import { appendFile, readFile, writeFile } from "node:fs/promises";
import { conceptRecordSchema } from "../../src/domain/schema.js";
import { ReuseService, reuseRevision } from "../../src/reuse/service.js";
import { candidateDigest } from "../../src/personal/candidate-identity.js";
import { portableConcept } from "../fixtures/growth-assets.js";
import { cleanupFixtures, fixture, task } from "./fixtures.js";

afterEach(cleanupFixtures);
const concept = conceptRecordSchema.parse(portableConcept);
async function prepare() {
  const f = await fixture();
  const reuse = new ReuseService(f.project, f.personal, f);
  await f.personal.saveConcept(concept);
  const { id: taskId } = await f.projectService.startTask({ title: "Draft", goal: "Protect concurrent writes" });
  const base = { taskId, conceptId: concept.id, revision: reuseRevision(concept) };
  const get = { ...base, operationId: "get", stage: "retrieved" } as const;
  const event = (type: string, target = taskId) => f.projectService.recordEvent({ type, taskId: target, summary: "Checked revision", evidence: [] });
  return { ...f, reuse, event, get, base };
}

it("serializes retries and counts only helped chains supported by ordered evidence", async () => {
  const { reuse, event, get, base, projectService, project, paths } = await prepare();
  await expect(reuse.record(get)).rejects.toMatchObject({ code: "REUSE_DISABLED" });
  await reuse.tracking("enable");
  const early = await event("design-decision");
  const got = await reuse.record(get);
  expect((await reuse.record(get)).id).toBe(got.id);
  await expect(reuse.record({ ...get, operationId: "two" })).rejects.toMatchObject({ code: "REUSE_ORDER" });
  await expect(reuse.record({ ...get, conceptId: "x" })).rejects.toMatchObject({ code: "REUSE_OPERATION_CONFLICT" });
  const apply = { ...base, operationId: "apply", stage: "applied", previousId: got.id, actionEventId: early.id } as const;
  await expect(reuse.record(apply)).rejects.toMatchObject({ code: "REUSE_EVIDENCE_MISMATCH" });
  await project.saveTask(task());
  const other = await event("design-decision", "task-1");
  await expect(reuse.record({ ...apply, actionEventId: other.id })).rejects.toMatchObject({ code: "REUSE_EVIDENCE_MISMATCH" });
  const used = await reuse.record({ ...apply, actionEventId: (await event("lesson-check")).id });
  const verify = { ...base, operationId: "verify", stage: "verified", previousId: used.id,
    resultEventId: (await event("test-result")).id, outcome: "helped" } as const;
  const writers = await Promise.all([reuse.record(verify), reuse.record(verify)]);
  expect(writers[0].id).toBe(writers[1].id);
  await projectService.completeTask(base.taskId, "done");
  expect((await reuse.record(verify)).id).toBe(writers[0].id);
  await expect(reuse.record({ ...get, operationId: "late" })).rejects.toMatchObject({ code: "REUSE_TASK_INACTIVE" });
  await reuse.tracking("disable");
  await expect(reuse.record(get)).rejects.toMatchObject({ code: "REUSE_DISABLED" });
  expect(await reuse.summary()).toMatchObject({ retrieved: 1, applied: 1, verified: 1, unknown: 0 });
  expect(await readFile(paths.project.events, "utf8")).not.toContain(concept.principle);
});

it("rejects stale revisions even after same-millisecond A-B-A changes, ignoring confidence", async () => {
  const { reuse, personal, get, event } = await prepare();
  await reuse.tracking("enable");
  const got = await reuse.record(get);
  const before = { ...concept, recordedAt: concept.reviewedAt, summary: "edited" };
  expect(reuseRevision({ ...concept, confidence: 0.2, history: [before] })).toBe(get.revision);
  const updated = { ...concept, history: [before, { ...before, boundary: "Another boundary" }] };
  await personal.saveConcept(updated);
  await expect(reuse.record({ ...get, operationId: "apply", stage: "applied", previousId: got.id,
    actionEventId: (await event("lesson-check")).id })).rejects.toMatchObject({ code: "REUSE_STALE" });
  expect(await reuse.summary()).toMatchObject({ retrieved: 0, stale: 1 });
});

it("warns on concurrent retirement, excludes historical bare events and refuses corrupt tails", async () => {
  const { reuse, project, event, personal, paths, get } = await prepare();
  await reuse.tracking("enable");
  await expect(event("lesson-reuse")).rejects.toMatchObject({ code: "RESERVED_EVENT_TYPE" });
  await project.appendEvent({ id: "legacy", type: "lesson-reuse", summary: "old", evidence: [], at: concept.reviewedAt });
  const append = project.appendEvent.bind(project);
  vi.spyOn(project, "appendEvent").mockImplementationOnce(async e => {
    await append(e);
    await personal.saveConcept({ ...concept, status: "obsolete" });
  });
  expect(await reuse.record(get)).toMatchObject({ warning: "REUSE_STALE" });
  expect(await reuse.summary()).toMatchObject({ stale: 1, unknown: 1, verified: 0 });
  await appendFile(paths.project.events, "{");
  const before = await readFile(paths.project.events);
  await expect(reuse.record(get)).rejects.toThrow();
  expect(await readFile(paths.project.events)).toEqual(before);
});

it("separates a valid final JSON object without a newline from the next receipt", async () => {
  const { reuse, get, paths, project } = await prepare();
  await reuse.tracking("enable");
  const raw = await readFile(paths.project.events, "utf8");
  await writeFile(paths.project.events, raw.trimEnd());
  const receipt = await reuse.record(get);
  expect((await project.readEvents()).at(-1)).toEqual(receipt);
});

it("checks the exact approval receipt when screening a revised lesson", async () => {
  const { reuse, get, personal } = await prepare();
  await reuse.tracking("enable");
  const id = "review-candidate-1";
  const original = { ...concept, id, provenance: { candidateId: id, taskId: concept.taskId,
    reviewId: concept.reviewId, sourceSummary: "test", evidenceRefs: [], decisionReceiptId: "receipt" } };
  await personal.appendDecisionReceipt({ id: "receipt", candidateId: id, actor: "human", decision: "approve",
    source: "test", at: concept.reviewedAt, candidateDigest: candidateDigest({ ...original, status: "approved" }) });
  await personal.saveConcept({ ...original, confidence: 0.4 });
  expect((await reuse.inspect(id)).status).toBe("approved");
  const changed = { ...original, boundary: "different audience" };
  await personal.saveConcept(changed);
  await expect(reuse.record({ ...get, conceptId: id, revision: reuseRevision(changed) }))
    .rejects.toMatchObject({ code: "REUSE_STALE" });
  expect((await reuse.inspect(id)).status).toBe("needs-approval");
});
