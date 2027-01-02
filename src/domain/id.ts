import { z } from "zod";

export const restrictedIdSchema = z
  .string()
  .min(1)
  .max(160)
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9._-]*$/,
    "Identifiers may only contain letters, numbers, dot, underscore, and hyphen",
  );
