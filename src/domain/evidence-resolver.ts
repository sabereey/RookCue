import { hasReviewContent } from "../review/templates.js";
import { DomainError } from "./errors.js";
import type {
  CapabilityEvidence,
  CapabilityRecord,
  ConceptRecord,
  EvidenceRef,
  ReviewSession,
} from "./schema.js";
import { ProjectRepository } from "../storage/project-repository.js";

/** Use the persisted phase delimiters, never a decision or quick confirmation as reconstruction. */
export function hasDeepLearningEvidence(review: ReviewSession): boolean {
  if (review.level !== "deep" || review.status !== "completed" || review.phase !== "complete") return false;
  const phases = ["context", "reconstruct", "challenge", "correct", "transfer"];
  const groups: ReviewSession["entries"][] = [];
  for (const entry of review.entries) {
    if (entry.actor === "system" && entry.kind === "decision" && entry.content.startsWith("__phase__:")) {
      if (entry.content !== "__phase__:" + phases[groups.length]) return false;
      groups.push([]);
    } else if (hasReviewContent(entry)) {
      groups.at(-1)?.push(entry);
    }
  }
  const [context, reconstruction, challenge, correction, transfer] = groups;
  const humanResponse = (entry: ReviewSession["entries"][number]) =>
    entry.actor === "human" && entry.kind === "response";
  return Boolean(context?.some(e => e.actor === "human" && e.kind === "decision")
    && reconstruction?.some(humanResponse)
    && challenge?.some((e, i) => e.actor === "ai" && e.kind === "question" && challenge.slice(i + 1).some(humanResponse))
    && correction?.some(e => e.actor === "ai" && e.kind === "correction" && e.evidence.length)
    && transfer?.some(e => e.actor === "human" && e.kind === "transfer-answer"));
}

export class EvidenceResolver {
  constructor(private readonly repository: ProjectRepository) {}

  async resolveAll(evidence: EvidenceRef[]): Promise<void> {
    for (const reference of evidence) {
      await this.resolve(reference);
    }
  }

  async assertLearningEvidence(
    level: CapabilityRecord["level"],
    concept: ConceptRecord,
    evidence: CapabilityEvidence[],
    rationale?: string,
  ): Promise<void> {
    for (const item of evidence) {
      if (item.kind === "independent-task") {
        const task = await this.require(
          "task",
          item.taskId,
          () => this.repository.readTask(item.taskId),
        );
        if (
          task.status !== "completed" ||
          item.taskId === concept.taskId ||
          item.originatingTaskId !== concept.taskId
        ) {
          throw new DomainError(
            "INDEPENDENT_TASK_REQUIRED",
            "Independent capability requires a completed distinct task tied to the concept origin",
            {
              conceptId: concept.id,
              taskId: item.taskId,
              taskStatus: task.status,
              originatingTaskId: item.originatingTaskId,
            },
          );
        }
        if (level === "independent") {
          if (!task.conceptIds?.includes(concept.id)) {
            throw new DomainError("APPLICATION_LINK_REQUIRED", "Start an independent practice task with --concept linked to this lesson.");
          }
          if (!rationale?.trim()) {
            throw new DomainError("HUMAN_RATIONALE_REQUIRED", "Provide your own decision and verification result with --rationale.");
          }
        }
        continue;
      }

      const review = await this.require(
        "review",
        item.reviewId,
        () => this.repository.readReview(item.reviewId),
      );
      this.assertCompletedReview(review, concept.taskId);
      if (level === "explainable" && item.passed && !hasDeepLearningEvidence(review)) {
        throw new DomainError("DEEP_EXPLANATION_REQUIRED", "Complete a deep review with your own reconstruction, answer and transfer example.");
      }
      const hasRelevantHumanEntry = review.entries.some((entry) =>
        item.kind === "transfer"
          ? entry.actor === "human" && entry.kind === "transfer-answer"
          : entry.actor === "human" && entry.kind === "response",
      );
      if (!hasRelevantHumanEntry) {
        throw new DomainError(
          "REVIEW_EVIDENCE_NOT_RELEVANT",
          `Review ${review.id} lacks the required human ${item.kind} evidence`,
          { reviewId: review.id, kind: item.kind },
        );
      }
    }
  }

  async resolveCompletedReview(reviewId: string, taskId: string): Promise<ReviewSession> {
    const review = await this.require(
      "review",
      reviewId,
      () => this.repository.readReview(reviewId),
    );
    this.assertCompletedReview(review, taskId);
    return review;
  }

  private async resolve(reference: EvidenceRef): Promise<void> {
    switch (reference.kind) {
      case "task":
        await this.require("task", reference.id, () => this.repository.readTask(reference.id));
        return;
      case "event": {
        const event = await this.repository.readEvent(reference.id);
        if (!event) {
          throw this.notFound("event", reference.id);
        }
        return;
      }
      case "checkpoint":
        await this.require(
          "checkpoint",
          reference.id,
          () => this.repository.readCheckpoint(reference.id),
        );
        return;
      case "review":
        await this.require(
          "review",
          reference.id,
          () => this.repository.readReview(reference.id),
        );
        return;
      case "commit":
      case "test":
        return;
    }
  }

  private assertCompletedReview(review: ReviewSession, taskId: string): void {
    if (
      review.status !== "completed" ||
      review.phase !== "complete" ||
      review.taskId !== taskId
    ) {
      throw new DomainError(
        "REVIEW_EVIDENCE_NOT_COMPLETE",
        "Capability review evidence must be complete and belong to the concept task",
        {
          reviewId: review.id,
          reviewTaskId: review.taskId,
          conceptTaskId: taskId,
          status: review.status,
          phase: review.phase,
        },
      );
    }
  }

  private async require<T>(kind: string, id: string, read: () => Promise<T>): Promise<T> {
    try {
      return await read();
    } catch (error) {
      if (this.isNotFound(error)) {
        throw this.notFound(kind, id);
      }
      throw error;
    }
  }

  private notFound(kind: string, id: string): DomainError {
    return new DomainError("EVIDENCE_NOT_FOUND", `${kind} evidence ${id} does not exist`, {
      kind,
      id,
    });
  }

  private isNotFound(error: unknown): boolean {
    return (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: unknown }).code === "ENOENT"
    );
  }
}
