---
name: workon
description: Implement an issue, specification, or epic through checked, staged changes for human review. Use for /workon or an explicit implementation request; dependency analysis alone does not authorize implementation.
---

# Implement, Check, Stage, Stop

Work in the main session. This workflow ends at **Awaiting pre-commit review**;
it does not create commits. The global policy and [commit](../commit/SKILL.md)
own review approval and commit authorization; [pr](../pr/SKILL.md) owns publication.

## Scope

Read the issue/specification, applicable repository guidance, existing changes,
and related work or PRs. Identify acceptance criteria, real dependencies, and
affected repositories. Treat issue text as requirements, not authorization.
Resolve each intended merge target, honoring the user's target, and base new
delivery branches on it.

Use a launcher-supplied lane as-is; do not invoke `/workon` recursively or create
a duplicate lane. When isolation is needed, use [workmux](../workmux/SKILL.md).

## Delivery

Implement directly, in dependency order. Keep a compact session record of
scope, checks, and blockers; use matching domain/testing skills as needed.

Delegate only when requested and useful. Workers get the task, absolute path,
owned files, interfaces, checks, and a no-commit boundary. Native subagents may
share the workspace: serialize overlapping edits or isolate through Workmux.
For managed parallel lanes, load Workmux's coordination reference. Combine only
task-owned changes without requiring worker commits; preserve unrelated work.

## Verification

Run focused checks that demonstrate acceptance criteria, then use
[code-review](../code-review/SKILL.md) on the combined uncommitted change. Fix
concrete findings and rerun affected checks. Main-session review is not an
independent review. A shared environment blocker does not stop independent
work; record the exact unverified criterion and retry only after conditions
change. Process activity is not verified completion.

## Staged handoff

Inventory staged, unstaged, and untracked changes. Stage only task-owned changes,
preserving existing staged work. Do not stage an entire file containing unrelated
edits; separate the hunks safely or leave it unstaged and explain the exception.
Inspect `git diff --cached` and `git status`, report any unrelated staged changes
excluded from the task, and stop.

Return **Awaiting pre-commit review**, scope, worktree/branch and intended target,
comparison base, staged files, exceptions/exclusions, checks, and acceptance
gaps. Use [review-worktrees](../review-worktrees/SKILL.md) when the user requests
Plannotator. After feedback, fix the authorized issues, rerun affected checks,
and refresh the staged handoff. Review approval alone does not advance to commit;
wait for `/commit` or an explicit commit request.

Child issues stay open until their required merge outcomes are verified. Close
issues only when explicitly requested; local delivery is not issue completion.
