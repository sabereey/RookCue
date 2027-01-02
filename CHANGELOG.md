# Changelog

English | [简体中文](CHANGELOG_CN.md)

## Unreleased

## 0.2.0-beta.1

- `status --explain` separates recovery, pending decisions, recording, workspace rules and invitation claims.
- Optional project-local `reuse` receipts distinguish screened matches, actions and observed outcomes. Tracking starts off.
- Deep review waits for nonblank human input. New explainable and independent assessments require stronger supporting records. Existing ratings remain readable.
- `growth report --dual` shows work and learning separately. Default reports retain schema v1.

[Compatibility, permissions and rollback](docs/releases/0.2.0-beta.1.md)

## 0.1.0-beta.13

- Knowledge search now returns only approved lessons. Obsolete lessons remain available by ID for historical inspection.
- The shared skill can retry with up to two focused synonyms, identifiers, or Chinese/English equivalents when the first search yields no applicable lesson. It checks approval status and applicability before suggesting a result.
- Installation verification now upgrades from beta.12.

See the [beta.13 release notes](docs/releases/0.1.0-beta.13.md).

## 0.1.0-beta.12

- Added Claude Code plugin and repository marketplace manifests (`.claude-plugin/marketplace.json` and `plugins/growth-memory/.claude-plugin/plugin.json`), packaged in plugin and source release archives.
- Shared agent setup recognizes enabled Claude Code plugins as `plugin-managed` without installing a duplicate global skill link, and migrates cleanly once disabled.
- Fixed `rookcue help` (and `rookcue help <command>`) to exit with code `0` instead of `64`.
- Synchronized version checks and upgrade verification against the `0.1.0-beta.11` baseline.

See [beta.12 release notes](docs/releases/0.1.0-beta.12.md) for downloads and upgrade details.

## 0.1.0-beta.11

- The shared installer automatically connects detected Antigravity installations.
- Projects can opt in to quiet recording. A completed task with a reusable,
  evidence-backed lesson can prompt one quick review across connected assistants.
- Starting a review and saving the proposed lesson remain separate user decisions.
- Installation checks cover upgrades from beta.10 and recovery through Antigravity's shared skill.

See [beta.11 release notes](docs/releases/0.1.0-beta.11.md) for downloads and upgrade details.

## 0.1.0-beta.10

- Cross-agent checkpoint saves can require the version the agent read. If another
  agent has saved newer progress or closed the task, the guarded save is rejected.
- The shared skill uses guarded saves and explains how to reload and reconcile progress.
- The beta.9 upgrade check verifies existing task and knowledge data, shared
  skill connections, and recovery from a checkpoint conflict.

See [beta.10 release notes](docs/releases/0.1.0-beta.10.md) for downloads and upgrade details.

## 0.1.0-beta.9

- Shared installation for Grok, Claude Code and eligible Codex installations.
- Structured task handoffs with per-step attribution, artifacts, constraints,
  current scope and explicit pending acceptance. Legacy checkpoints remain readable.
- English/Chinese onboarding and release documentation.
- Unified version updates, runtime source pins, CI and tag-triggered releases.
- Fresh-install and beta.8 upgrade checks preserve project/personal data.
- Updated Zod to 4.6.7 to include its constrained-collection validation security fix.

See [release notes](docs/releases/0.1.0-beta.9.md) for assets and upgrade details.
Earlier beta work predates the automated release workflow; beta.9 does not imply
that earlier version strings had corresponding immutable GitHub Releases.
