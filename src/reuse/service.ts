import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { DomainError } from "../domain/errors.js";
import { candidateDigest } from "../personal/candidate-identity.js";
import { projectEventSchema, type KnowledgeDecisionReceipt, restrictedIdSchema, type ConceptRecord, type ProjectEvent } from "../domain/schema.js";
import { contentEpoch } from "../growth/content-epoch.js";
import { GrowthRepository } from "../growth/repository.js";
import { contentFingerprint, type GrowthSnapshot } from "../growth/schema.js";
import type { PersonalRepository } from "../storage/personal-repository.js";
import type { ProjectRepository } from "../storage/project-repository.js";
import { assertSafePath } from "../storage/snapshot-files.js";
import { reuseInputSchema, type ReuseInput } from "./schema.js";

export function reuseRevision(concept: ConceptRecord): string {
  const history = [...concept.history].sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt));
  const changes = history.filter((before, i) => {
    const after = history[i + 1] ?? concept;
    return before.principle !== after.principle || before.boundary !== after.boundary;
  });
  const epoch = contentEpoch(concept, Infinity, []);
  return createHash("sha256").update(JSON.stringify([
    contentFingerprint(concept), changes.length, epoch.revised ? epoch.changedAt : "initial",
  ])).digest("hex");
}

function approvedForReuse(concept: ConceptRecord, receipts: KnowledgeDecisionReceipt[]) {
  if (concept.status !== "approved") return false;
  const provenance = concept.provenance;
  if (!provenance?.decisionReceiptId) {
    // Legacy records lack digests. Do not extend their approval to revised wording.
    const original = concept.history[0] ?? concept;
    return original.principle === concept.principle && original.boundary === concept.boundary;
  }
  const latest = receipts.filter(r => r.candidateId === concept.id).at(-1);
  return provenance.candidateId === concept.id && provenance.reviewId === concept.reviewId &&
    provenance.taskId === concept.taskId && latest?.id === provenance.decisionReceiptId &&
    latest.decision === "approve" && latest.candidateDigest === candidateDigest({ ...concept, status: "approved" });
}

function key(input: ReuseInput) {
  return JSON.stringify([input.taskId, input.conceptId, input.revision]);
}

type Step = { event: ProjectEvent; input: ReuseInput; index: number };
type Chain = Step[];
type Index = Map<string, { event: ProjectEvent; index: number }>;

function validateNext(input: ReuseInput, chain: Chain, seen: Index) {
  const last = chain.at(-1);
  const expected = input.stage === "verified" ? "applied" : input.stage === "applied" ? "retrieved" : undefined;
  if (last?.input.stage !== expected || (input.stage !== "retrieved" && last?.event.id !== input.previousId)) {
    throw new DomainError("REUSE_ORDER", "Use the preceding stage of the same task, lesson and revision exactly once.");
  }
  if (input.stage === "retrieved") return;
  const proof = seen.get(input.stage === "applied" ? input.actionEventId : input.resultEventId);
  const allowed = input.stage === "applied" ? ["lesson-check", "design-decision"] : ["test-result", "manual-result"];
  if (!proof || proof.index <= last!.index || proof.event.taskId !== input.taskId || !allowed.includes(proof.event.type)) {
    throw new DomainError("REUSE_EVIDENCE_MISMATCH", "Reference a later action or result from this task.");
  }
}

// Log order establishes causality even if the wall clock moves backwards.
function replay(events: ProjectEvent[]) {
  const seen: Index = new Map();
  const operations = new Map<string, Step>();
  const chains = new Map<string, Chain>();
  const unknown: ProjectEvent[] = [];
  const invalid = new Set<string>();
  events.forEach((event, index) => {
    if (event.type === "lesson-reuse") {
      const input = event.reuse?.input;
      if (!input) { unknown.push(event); return; }
      const id = key(input);
      const chain = chains.get(id) ?? [];
      const prior = operations.get(input.operationId);
      if (prior || seen.has(event.id) || input.taskId !== event.taskId) {
        invalid.add(id);
        if (prior) invalid.add(key(prior.input));
        unknown.push(event);
        return;
      }
      try {
        validateNext(input, chain, seen);
        const step = { event, input, index };
        chain.push(step);
        chains.set(id, chain);
        operations.set(input.operationId, step);
      } catch (error) {
        if (!(error instanceof DomainError)) throw error;
        invalid.add(id);
        unknown.push(event);
      }
    }
    seen.set(event.id, { event, index });
  });
  return { seen, operations, chains, unknown, invalid };
}

export function summarizeReuse(snapshot: GrowthSnapshot, bounds?: { from: string; to: string }, now?: Date) {
  const inPeriod = (event: ProjectEvent) => !bounds ||
    (Date.parse(event.at) >= Date.parse(bounds.from) && Date.parse(event.at) < Date.parse(bounds.to));
  const observable = now ? snapshot.events.filter(e => Date.parse(e.at) <= now.getTime()) : snapshot.events;
  const { chains, unknown, invalid } = replay(observable);
  const counts = { retrieved: 0, applied: 0, verified: 0, failed: 0, inconclusive: 0, stale: 0,
    unknown: unknown.filter(inPeriod).length, crossProjectVerified: 0, originUnknown: 0 };
  const concepts = new Map(snapshot.concepts.map(c => [c.id, c]));
  const tasks = new Set(snapshot.tasks.map(t => t.id));
  for (const [id, chain] of chains) {
    const selected = chain.filter(step => inPeriod(step.event));
    if (!selected.length || invalid.has(id)) continue;
    const { taskId, conceptId, revision } = chain[0]!.input;
    const concept = concepts.get(conceptId);
    if (!tasks.has(taskId) || !concept || concept.taskId === taskId) { counts.unknown++; continue; }
    if (!approvedForReuse(concept, snapshot.decisionReceipts) || revision !== reuseRevision(concept)) { counts.stale++; continue; }
    for (const { input } of selected) {
      if (input.stage !== "verified") { counts[input.stage]++; continue; }
      if (input.outcome !== "helped") { counts[input.outcome]++; continue; }
      counts.verified++;
      const origins = new Set(snapshot.capturedReviews.filter(r => r.taskId === concept.taskId
        && r.reviewId === concept.reviewId && (!now || Date.parse(r.capturedAt) <= now.getTime())).map(r => r.sourceId));
      if (!snapshot.sourceId || origins.size !== 1) counts.originUnknown++;
      else if (!origins.has(snapshot.sourceId)) counts.crossProjectVerified++;
    }
  }
  return counts;
}
export type ReuseSummary = ReturnType<typeof summarizeReuse>;

export class ReuseService {
  constructor(private readonly project: ProjectRepository, private readonly personal: PersonalRepository,
    private readonly options: { clock: () => Date; id: () => string }) {}

  tracking(mode: "status" | "enable" | "disable") {
    return mode === "status" ? this.project.readReuseTracking() : this.project.setReuseTracking(mode === "enable");
  }

  async summary() {
    const repository = new GrowthRepository(this.project, this.personal, this.options);
    return summarizeReuse(await repository.readSnapshot());
  }

  private async concept(id: string) {
    const root = this.personal.paths.personal;
    if (!await assertSafePath(join(root.concepts, id + ".json"), "file", root.base)) {
      throw new DomainError("REUSE_STALE", "The lesson is no longer available.");
    }
    return this.personal.readConcept(id);
  }

  private async approved(concept: ConceptRecord) {
    if (!concept.provenance?.decisionReceiptId) return approvedForReuse(concept, []);
    if (concept.id !== concept.reviewId + "-candidate-" + concept.ordinal) return false;
    const root = this.personal.paths.personal;
    await assertSafePath(join(root.reviews, concept.reviewId + ".decisions.jsonl"), "file", root.base);
    return approvedForReuse(concept, await this.personal.readDecisionReceipts(concept.id));
  }

  async inspect(conceptId: string) {
    const concept = await this.concept(restrictedIdSchema.parse(conceptId));
    const status = concept.status === "obsolete" ? "obsolete" : await this.approved(concept) ? "approved" : "needs-approval";
    return { conceptId, revision: reuseRevision(concept), status };
  }

  private async requireEnabled() {
    if (!(await this.project.readReuseTracking()).enabled) {
      throw new DomainError("REUSE_DISABLED", "Project reuse tracking requires separate permission.");
    }
  }

  async record(raw: ReuseInput): Promise<ProjectEvent & { warning?: string }> {
    const input = reuseInputSchema.parse(raw);
    await this.requireEnabled();
    return this.project.withMutationLock(async () => {
      await this.requireEnabled();
      const paths = this.project.paths.project;
      await assertSafePath(paths.events, "file", dirname(paths.base));
      const log = replay(await this.project.readEvents());
      const prior = log.operations.get(input.operationId);
      if (prior && JSON.stringify(prior.input) !== JSON.stringify(input)) {
        throw new DomainError("REUSE_OPERATION_CONFLICT", "This operation already has a different input.");
      }
      if (log.invalid.has(key(input))) throw new DomainError("REUSE_ORDER", "The stored chain is inconsistent.");
      if (prior) return this.checkedReceipt(prior.event, input);
      if ((await this.project.readState()).activeTaskId !== input.taskId ||
          (await this.project.readTask(input.taskId)).status !== "active") {
        throw new DomainError("REUSE_TASK_INACTIVE", "Record reuse during the active task.");
      }
      validateNext(input, log.chains.get(key(input)) ?? [], log.seen);
      const concept = await this.concept(input.conceptId);
      if (!await this.approved(concept) || concept.taskId === input.taskId || reuseRevision(concept) !== input.revision) {
        throw new DomainError("REUSE_STALE", "Use a current approved lesson from a different task.");
      }
      const event = projectEventSchema.parse({
        id: this.options.id(), at: this.options.clock().toISOString(), type: "lesson-reuse",
        taskId: input.taskId, summary: "Lesson reuse: " + input.stage, reuse: { version: 1, input },
      });
      await this.project.appendEvent(event);
      return this.checkedReceipt(event, input);
    });
  }

  private async checkedReceipt(event: ProjectEvent, input: ReuseInput) {
    // The personal library has a separate lock. Never roll back a committed project event.
    try {
      const current = await this.inspect(input.conceptId);
      if (current.status === "approved" && current.revision === input.revision) return event;
      return { ...event, warning: "REUSE_STALE" };
    } catch {
      return { ...event, warning: "REUSE_SOURCE_UNAVAILABLE" };
    }
  }
}
