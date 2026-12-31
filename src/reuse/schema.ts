import { z } from "zod";
import { restrictedIdSchema as id } from "../domain/id.js";

const base = {
  operationId: id, taskId: id, conceptId: id,
  revision: z.string().regex(/^[a-f0-9]{64}$/),
};
export const reuseInputSchema = z.discriminatedUnion("stage", [
  z.strictObject({ ...base, stage: z.literal("retrieved") }),
  z.strictObject({ ...base, stage: z.literal("applied"), previousId: id, actionEventId: id }),
  z.strictObject({ ...base, stage: z.literal("verified"), previousId: id, resultEventId: id,
    outcome: z.enum(["helped", "failed", "inconclusive"]) }),
]);
export const reusePayloadSchema = z.strictObject({ version: z.literal(1), input: reuseInputSchema });
export type ReuseInput = z.infer<typeof reuseInputSchema>;
