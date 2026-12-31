import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = process.cwd();
const pluginRoot = join(repoRoot, "plugins", "growth-memory");

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

describe("growth-memory Codex plugin manifest", () => {
  it("declares a valid local plugin manifest", () => {
    const manifest = readJson<{
      name: string;
      version: string;
      description: string;
      skills: string;
      author: { name: string };
      interface: {
        displayName: string;
        shortDescription: string;
        longDescription: string;
        developerName: string;
        category: string;
        capabilities: string[];
        defaultPrompt: string[];
      };
    }>(join(pluginRoot, ".codex-plugin", "plugin.json"));

    expect(manifest.name).toBe("growth-memory");
    expect(manifest.version).toBe(readJson<{ version: string }>(join(repoRoot, "package.json")).version);
    expect(manifest.description).toContain("local-first");
    expect(manifest.skills).toBe("./skills/");
    expect(manifest.author.name).toBe("Growth Memory");
    expect(manifest.interface.displayName).toBe("RookCue");
    expect(manifest.interface.category).toBe("Productivity");
    expect(manifest.interface.capabilities).toEqual(["Interactive", "Write"]);
    expect(manifest.interface.defaultPrompt).toHaveLength(3);
    for (const prompt of manifest.interface.defaultPrompt) {
      expect(prompt.length).toBeLessThanOrEqual(128);
    }
  });

  it("declares a repo-local marketplace entry for testing", () => {
    const marketplace = readJson<{
      name: string;
      interface: { displayName: string };
      plugins: Array<{
        name: string;
        source: { source: string; path: string };
        policy: { installation: string; authentication: string };
        category: string;
      }>;
    }>(join(repoRoot, ".agents", "plugins", "marketplace.json"));

    expect(marketplace.name).toBe("growth-memory-local");
    expect(marketplace.interface.displayName).toBe("Growth Memory Local");
    expect(marketplace.plugins).toEqual([
      {
        name: "growth-memory",
        source: {
          source: "local",
          path: "./plugins/growth-memory",
        },
        policy: {
          installation: "AVAILABLE",
          authentication: "ON_INSTALL",
        },
        category: "Productivity",
      },
    ]);
  });

  it("declares valid Claude Code plugin and marketplace manifests", () => {
    const pkgVersion = readJson<{ version: string }>(join(repoRoot, "package.json")).version;
    const claudePlugin = readJson<{
      name: string;
      version: string;
      description: string;
      author: { name: string };
      homepage: string;
      repository: string;
      license: string;
      keywords: string[];
    }>(join(pluginRoot, ".claude-plugin", "plugin.json"));

    expect(claudePlugin.name).toBe("growth-memory");
    expect(claudePlugin.version).toBe(pkgVersion);
    expect(claudePlugin.description).toContain("Local-first");
    expect(claudePlugin.author.name).toBe("RookCue");
    expect(claudePlugin.homepage).toBe("https://rookcue.com/");
    expect(claudePlugin.license).toBe("GPL-3.0-only");
    expect(claudePlugin.keywords).toContain("claude-code");

    const claudeMarketplace = readJson<{
      name: string;
      description: string;
      owner: { name: string };
      plugins: Array<{ name: string; source: string; description: string }>;
    }>(join(repoRoot, ".claude-plugin", "marketplace.json"));

    expect(claudeMarketplace.name).toBe("rookcue");
    expect(claudeMarketplace.description.length).toBeGreaterThan(10);
    expect(claudeMarketplace.owner.name).toBe("RookCue");
    expect(claudeMarketplace.plugins).toEqual([
      {
        name: "growth-memory",
        source: "./plugins/growth-memory",
        description: expect.stringContaining("Local-first"),
      },
    ]);
  });
});

const skill = (name: string) => readFileSync(join(pluginRoot, "skills/growth-memory", name), "utf8");

it("requires a screened decision-time match, independent opt-in and evidence before completion", () => {
  const lookup = skill("references/lookup-and-recovery.md");
  for (const phrase of ["reuse tracking status", "reuse inspect", "reuse record", "actionEventId",
    "resultEventId", "before task completion", "Never backfill", "missing tool"]) expect(lookup).toContain(phrase);
  expect(skill("SKILL.md")).toContain("reuse tracking");
  expect(skill("references/background-recording.md")).toContain("reuse tracking");
});

it("keeps human reflection optional and separate from the recorded work", () => {
  expect(skill("references/background-recording.md")).toContain("快速复盘、自己讲一遍、跳过");
  expect(skill("references/review-and-approval.md")).toContain("先按你的理解讲讲");
  expect(skill("references/growth.md")).toContain("--rationale");
  expect(skill("references/growth.md")).not.toContain("0.1.0-beta.9");
});
