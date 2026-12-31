import { hasDeepLearningEvidence } from "../domain/evidence-resolver.js";
import { createHash } from "node:crypto";
import type { CapabilityHistoryEntry, CapabilityRecord } from "../domain/schema.js";
import { contentFingerprint, type GrowthSnapshot } from "./schema.js";

/** Baselines retain known facts only; their prior trajectory and wording are unknown. */
export function legacyCapabilityBaselines(records: CapabilityRecord[]): Extract<CapabilityHistoryEntry, { kind: "baseline" }>[] {
  return records.map((record) => ({
    kind: "baseline", operationId: `baseline-${createHash("sha256").update(record.conceptId).digest("hex")}`,
    conceptId: record.conceptId, previousLevel: null, newLevel: record.level,
    evidence: record.evidence, at: record.updatedAt, returnedRecord: record,
  }));
}

export type CapabilityHistoryWarning = "history-gap" | "unknown-content" | "stale-content" | "missing-concept" | "obsolete-concept";
export type CapabilityHistoryView = Exclude<CapabilityHistoryEntry, { kind: "noop" }> & {
  contentFingerprint?: string;
  warnings: CapabilityHistoryWarning[];
};

/** Pure read projection; no-op operation receipts never become growth events. */
export function capabilityHistory(snapshot: GrowthSnapshot, conceptId?: string): CapabilityHistoryView[] {
  const state = snapshot.capabilities;
  const entries = state.version === 1 ? legacyCapabilityBaselines(state.records) : state.history;
  const known = entries.filter((entry): entry is Exclude<CapabilityHistoryEntry, { kind: "noop" }> => entry.kind !== "noop");
  const missing = state.records.filter((record) => !known.some((entry) => entry.conceptId === record.conceptId));
  return [...known, ...legacyCapabilityBaselines(missing)]
    .filter((entry) => conceptId === undefined || entry.conceptId === conceptId)
    .map((entry) => {
      const concept = snapshot.concepts.find((item) => item.id === entry.conceptId);
      const warnings: CapabilityHistoryWarning[] = [];
      if (entry.kind === "baseline") warnings.push("history-gap", "unknown-content");
      else {
        const index = known.indexOf(entry);
        const previous = known.slice(0, index).reverse().find((item) => item.conceptId === entry.conceptId);
        if (entry.previousLevel !== null && previous?.newLevel !== entry.previousLevel) warnings.push("history-gap");
        if (concept && entry.contentFingerprint !== contentFingerprint(concept)) warnings.push("stale-content");
      }
      const latest = [...known].reverse().find((item) => item.conceptId === entry.conceptId);
      const current = state.records.find((record) => record.conceptId === entry.conceptId);
      if (entry === latest && JSON.stringify(current) !== JSON.stringify(entry.returnedRecord) && !warnings.includes("history-gap")) warnings.push("history-gap");
      if (!concept) warnings.push("missing-concept");
      else if (concept.status === "obsolete") warnings.push("obsolete-concept");
      return { ...entry, warnings };
    });
}

/** Report evidence available in this snapshot without regrading stored assessments. */
export function learningEvidence(snapshot: GrowthSnapshot, bounds: { from: string; to: string }, now: Date) {
  const counts = { historicalRatings: 0, selfAssessments: 0, deepExplanations: 0, transfers: 0,
    independentTasks: 0, unconfirmed: 0 };
  const transfers = new Set<string>();
  const independent = new Set<string>();
  const explanations = new Set<string>();
  for (const entry of capabilityHistory(snapshot)) {
    const inPeriod = (at: string) => Date.parse(at) >= Date.parse(bounds.from) && Date.parse(at) < Date.parse(bounds.to);
    if (Date.parse(entry.at) > now.getTime()) continue;
    if (entry.kind === "baseline") { if (inPeriod(entry.at)) counts.historicalRatings++; continue; }
    if (entry.newLevel === "seen" || entry.newLevel === "understood") {
      if (inPeriod(entry.at)) counts.selfAssessments++;
      continue;
    }
    const concept = snapshot.concepts.find(c => c.id === entry.conceptId);
    const provenance = concept?.provenance;
    const original = snapshot.reviews.find(r => r.id === concept?.reviewId && r.taskId === concept?.taskId);
    if (!concept || entry.warnings.length || !provenance?.sourceProject ||
        provenance.taskId !== concept.taskId || provenance.reviewId !== concept.reviewId ||
        ![snapshot.sourceId, snapshot.projectRoot].includes(provenance.sourceProject) ||
        !snapshot.tasks.some(t => t.id === concept.taskId) ||
        original?.status !== "completed" || original.phase !== "complete") {
      if (inPeriod(entry.at)) counts.unconfirmed++;
      continue;
    }
    let confirmed = false;
    for (const evidence of entry.evidence) {
      if (evidence.kind === "independent-task") {
        const task = snapshot.tasks.find(t => t.id === evidence.taskId);
        if (entry.newLevel !== "independent" || !entry.input.rationale?.trim() ||
            evidence.originatingTaskId !== concept.taskId || task?.id === concept.taskId ||
            task?.status !== "completed" || !task.conceptIds?.includes(concept.id) ||
            !task.completedAt || Date.parse(task.completedAt) > now.getTime()) continue;
        if (inPeriod(task.completedAt)) independent.add(task.id);
      } else {
        const review = snapshot.reviews.find(r => r.id === evidence.reviewId && r.taskId === concept.taskId);
        if (entry.newLevel !== "explainable" || !evidence.passed || !review || !hasDeepLearningEvidence(review) ||
            !review.completedAt || Date.parse(review.completedAt) > now.getTime()) continue;
        if (inPeriod(review.completedAt)) (evidence.kind === "transfer" ? transfers : explanations).add(review.id);
      }
      confirmed = true;
    }
    if (!confirmed && inPeriod(entry.at)) counts.unconfirmed++;
  }
  return { ...counts, deepExplanations: explanations.size, transfers: transfers.size, independentTasks: independent.size };
}
