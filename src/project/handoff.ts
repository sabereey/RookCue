import { createHash } from "node:crypto";
import { join } from "node:path";
import { readSafeFile } from "../storage/snapshot-files.js";
import { handoffSchema, type TaskRecord, type Checkpoint, type Handoff } from "../domain/schema.js";

export function readCheckpointHandoff(checkpoint?: Checkpoint): Handoff | undefined {
  const parsed = handoffSchema.safeParse(checkpoint?.snapshot.handoff);
  return parsed.success ? parsed.data : undefined;
}

export function describeNextAction(task?: TaskRecord, handoff?: Handoff) {
  if (task?.status !== "active") return "none";
  if (!handoff) return "inspect";
  if (handoff.state === "awaiting-user") return "await-user";
  return handoff.state === "blocked" ? "blocked" : "resume";
}

// The standalone binary cannot assume that the skill directory is installed beside it.
export async function inspectWorkspaceRule(root: string) {
  try {
    const rule = await readSafeFile(join(root, ".agents/rules/rookcue-recording.md"), root);
    if (rule === undefined) return "absent";
    const digest = createHash("sha256").update(rule.replace(/\r\n/g, "\n")).digest("hex");
    return digest === "ed5218cf507a44418b45cc62b957808b7b5cea1ad851aacbca8fe968624e6c7b" ? "matches" : "custom";
  } catch {
    return "unknown";
  }
}
