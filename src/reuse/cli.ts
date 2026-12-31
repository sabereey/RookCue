import type { Command } from "commander";
import { z } from "zod";
import { restrictedIdSchema } from "../domain/schema.js";
import { reuseInputSchema } from "./schema.js";
import type { ReuseService } from "./service.js";

type Options = { project: string; personal?: string; json?: boolean };
type Helpers = {
  createServices(project: string, personal?: string): { reuseService: ReuseService };
  addProjectOption(c: Command): Command;
  addPersonalOption(c: Command): Command;
  addJsonOption(c: Command): Command;
  respondSuccess(json: boolean, data: unknown): void;
  parseWithSchema<T>(schema: z.ZodType<T>, raw: unknown, code: string, message: string): T;
  parseJsonValue<T>(label: string, raw: string, schema: z.ZodType<T>): T;
};

export function registerReuseCommands(program: Command, h: Helpers) {
  const group = program.command("reuse").description("Trace screened lessons, decisions and results locally");
  const command = (name: string) => h.addJsonOption(h.addPersonalOption(h.addProjectOption(group.command(name))));
  const service = (o: Options) => h.createServices(o.project, o.personal).reuseService;
  command("tracking").description("Separate opt-in. Project readers can see lesson and event IDs.")
    .argument("[mode]", "status|enable|disable", "status")
    .action(async (raw: string, o: Options) => {
      const mode = h.parseWithSchema(z.enum(["status", "enable", "disable"]), raw, "INVALID_INPUT", "Invalid tracking mode.");
      h.respondSuccess(Boolean(o.json), await service(o).tracking(mode));
    });
  command("inspect").requiredOption("--concept <id>", "lesson ID")
    .action(async (o: Options & { concept: string }) =>
      h.respondSuccess(Boolean(o.json), await service(o).inspect(h.parseWithSchema(restrictedIdSchema, o.concept, "INVALID_INPUT", "Invalid concept ID."))));
  command("record").requiredOption("--input <json>", "retrieved, applied or verified reference")
    .action(async (o: Options & { input: string }) =>
      h.respondSuccess(Boolean(o.json), await service(o).record(h.parseJsonValue("reuse", o.input, reuseInputSchema))));
  command("summary").description("Count current evidence, with stale and unknown records separated")
    .action(async (o: Options) => h.respondSuccess(Boolean(o.json), await service(o).summary()));
}
