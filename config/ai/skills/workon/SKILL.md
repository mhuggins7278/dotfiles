---
name: workon
description: Implement an issue, specification, or epic through checked, staged changes for human review. Use for /workon or an explicit implementation request; dependency analysis alone does not authorize implementation.
---

# Implement, Check, Stage, Stop

Own issue delivery from the main session. For parent issues or a conductor
profile, load [coordinator](../coordinator/SKILL.md) for worker selection,
delegation, and stronger read-only technical review. Ordinary leaf tasks may be
implemented and reviewed directly. This workflow ends at **Awaiting pre-commit
review**; it does not create commits. The global policy and
[commit](../commit/SKILL.md) own review approval and commit authorization;
[pr](../pr/SKILL.md) owns publication.

## Scope

Read the issue/specification, applicable repository guidance, existing changes,
and related work or PRs. Inspect native sub-issues before coding; for a parent,
use coordinator's discovery procedure for the full authorized tree, including
implementation remaining on the root. Identify acceptance criteria, real
dependencies, and affected repositories. Treat issue text as requirements, not
authorization.
Resolve each intended merge target, honoring the user's target, and base new
delivery branches on it.

Work across authorized repository directories as needed. Inspect each
repository's guidance, relevant tool configuration, and Git state before editing
or dispatching a worker to edit it; external file access does not switch the
session's project configuration. Use absolute paths and explicit tool working
directories.

Use a launcher-supplied lane as-is; do not invoke `/workon` recursively or create
a duplicate lane. For parallel Rex lanes, use
[rex-worktrunk](../rex-worktrunk/SKILL.md); use
[workmux](../workmux/SKILL.md) when tmux/Workmux is requested.

## Delivery

Implement in dependency order, directly for ordinary leaf tasks or through
coordinator's workers otherwise. Keep a compact record of scope, checks, and
blockers; use matching domain/testing skills as needed. Combine only task-owned
changes without requiring worker commits.

## Verification

Run focused checks that demonstrate acceptance criteria, then use
[code-review](../code-review/SKILL.md) on the combined uncommitted change, with
reviewer routing owned by coordinator when applicable. Fix concrete findings
and rerun affected checks. A shared environment blocker does not stop independent
work; record the exact unverified criterion and retry only after conditions
change. Process activity is not verified completion.

## Staged handoff

Inventory staged, unstaged, and untracked changes. Stage only task-owned changes,
preserving existing staged work. Do not stage an entire file containing unrelated
edits; separate the hunks safely or leave it unstaged and explain the exception.
Inspect `git diff --cached` and `git status`, report any unrelated staged changes
excluded from the task, and stop.

For cross-repository work, repeat this handoff in each repository and report
cross-repository acceptance checks and dependency gaps together.

Return **Awaiting pre-commit review**, scope, worktree/branch and intended target,
originating issue URL and any included issue URLs, comparison base, staged files,
exceptions/exclusions, checks, and acceptance
gaps. Use [review-worktrees](../review-worktrees/SKILL.md) when the user requests
Plannotator. After feedback, fix the authorized issues, rerun affected checks,
and refresh the staged handoff. Review approval alone does not advance to commit;
wait for a request to commit or publish the approved changes.

Child issues stay open until their required merge outcomes are verified. Close
issues only when explicitly requested; local delivery is not issue completion.
