---
name: plannotator-review
description: Review a local diff or pull request in Plannotator and handle human feedback.
disable-model-invocation: true
---

# Review in Plannotator

Use an exposed Plannotator tool when it supports code review; otherwise run
`plannotator review [--base <ref>] [--diff-type <type>] [directory-or-pr-url]`
in the foreground and wait. Quote paths with spaces. For a stacked branch,
`--base` selects the branch immediately below it; these flags are session-only.

Apply authorized feedback in the directory identified by the review. For an
assembled implementation handoff, use
[review-worktrees](../review-worktrees/SKILL.md) for scope, checks, and staging.
Empty output or `Review session closed without feedback.` means dismissal:
acknowledge and stop. Approval accepts the reviewed diff; it does not authorize
a commit, push, PR, or merge.

In OpenCode, the plugin owns `/plannotator-review`. The explicit shell fallback
is `/plannotator-review-cli`; do not maintain a competing native command.
