import { spawnSync } from "node:child_process";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { cleanupFixtures, fixture } from "../growth/fixtures.js";

afterEach(cleanupFixtures);
function cli(root: string, args: string[], project = "project") {
  const result = spawnSync(process.execPath, ["dist/src/cli.js", ...args, "--project", join(root, project), "--json"],
    { encoding: "utf8", env: { ...process.env, GROWTH_MEMORY_HOME: join(root, "personal") } });
  expect(result.status, result.stdout + result.stderr).toBe(0);
  return JSON.parse(result.stdout).data;
}

it("keeps empty status, disable and summary read-only", async () => {
  const { root } = await fixture();
  for (const mode of ["status", "disable"]) expect(cli(root, ["reuse", "tracking", mode])).toEqual({ enabled: false });
  expect(cli(root, ["reuse", "summary"])).toMatchObject({ retrieved: 0, verified: 0 });
  expect(await readdir(root)).toEqual([]);
});
