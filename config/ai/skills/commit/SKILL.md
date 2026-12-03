---
name: commit
description: Commit a reviewed staged diff, including when requested PR publication requires it, or stage selected changes. Use for /commit, commit or staging requests, or the PR workflow.
---

# Commit the Reviewed Index

`/commit` or an explicit commit request authorizes a local commit, not a push,
PR, or merge. A request to create or update a PR also authorizes a commit of the
approved diff when needed for that PR; the [pr](../pr/SKILL.md) workflow owns
publication. Human approval of the exact staged diff is a separate prerequisite.
For a staging-only request, stage the requested changes, show the diff, and stop.

## Inspect and preserve scope

Read applicable repository guidance, `git status`, staged and unstaged diffs,
untracked files, and recent commit messages. For GLG repositories, follow
`~/.dotfiles/config/opencode/references/glg-workflow.md` for tracking and branch
rules; do not invent a second policy here.

If changes are already staged, preserve that selection. Do not run `git add`
again merely to commit: partially staged files may contain newer unreviewed
edits. If no changes are staged, select only the requested changes, scan for
secrets, stage them, and present them for review. Stop if scope is ambiguous or
the index includes unrelated work; do not silently unstage another person's work.
If the index is empty and nothing was requested for staging, report no commit.

## Check approval

Inspect the complete `git diff --cached --binary` and record the index tree with
`git write-tree`. Proceed only when the user has approved that staged content.
Approval from Plannotator or the prior implementation handoff counts if its
scope and content match the current index. A commit request explicitly accepting
the presented staged diff can serve as approval; a bare `/commit` without prior
review cannot. Present unreviewed or changed staged content and wait.

Run focused documented checks and
`~/.dotfiles/config/opencode/scripts/check-principles.sh`. Preserve the reviewed
index; check failures or materially changed content return to review. Immediately
before committing, verify `git write-tree` still matches the approved tree.

## Commit and verify

Draft a concise message consistent with repository history, explaining why.
Run `git commit -m "<message>"`, then inspect status and the resulting commit.
Verify its tree matches the approved tree; report the revision and remaining
changes. Do not use `git commit -a` or include unstaged files.

## Hooks and amendments

If a hook fails, fix the in-scope failure and present any changed staged diff
again. Retry the requested commit after approval; do not amend an older commit.
If a hook changes files after a successful commit, leave those changes for review
instead of automatically staging or amending them. If the resulting commit's
tree differs from the approved tree, disclose the mismatch and stop for review;
do not automatically rewrite history.

Amend only when explicitly requested, the commit was created in this session,
has not been pushed, and the amended content has been approved. Do not update
Git config, skip hooks, or run destructive commands without explicit requests.
Never commit credentials or files that may contain secrets.
