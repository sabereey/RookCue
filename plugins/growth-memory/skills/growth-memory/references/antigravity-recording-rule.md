---
trigger: always_on
---

# RookCue in this workspace

When the user asks to enable or disable RookCue recording for this workspace,
load the `growth-memory` skill and follow its project recording instructions.

For substantive work, if `.growth-memory/recording.json` exists at the workspace
project root, load `growth-memory` and check the project recording setting before
writing records. The rule itself does not grant consent. If the skill or setting
is unavailable, or the setting is off, continue the user's work quietly.

For opted-in work, keep recording in the background. At actual task completion,
offer a quick review only if there is a specific, evidence-backed lesson and the
skill's invitation command allows the prompt. Wait for the user to accept the
review. Saving any resulting lesson requires a separate approval.
