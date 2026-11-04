---
name: merge
description: Merge an already committed branch into an exact local target using Git. Use only when the user explicitly requests a local merge; use Workmux only when explicitly requested, and pr for PR delivery.
disable-model-invocation: true
allowed-tools: Read, Bash, Glob, Grep
---

**Arguments:** `$ARGUMENTS`

Merge the already committed current branch locally. Invocation authorizes a
local rebase and fast-forward merge, not new implementation commits, squash or
merge commits, a push, or PR publication. For ordinary delivery use
[pr](../pr/SKILL.md), not a local merge. Retain branches, worktrees, and terminal
lanes unless cleanup is explicitly requested; `--keep`/`-k` confirms retention.
Never skip hooks unless explicitly requested with `--no-verify`/`-n`.

1. Inspect status and the intended branch diff. If the worktree is dirty, stop;
   use [commit](../commit/SKILL.md) for reviewed task changes, and preserve
   unrelated work. Do not stage, stash, or auto-commit to enable a merge.
2. Record the reviewed source branch/SHA and resolve the exact local target with
   [local target resolution](../rebase/references/local-target.md). Do not fetch.
   Inspect the source/target diff and locate the target checkout with
   `wt list --format=json` when available. Inspect that checkout's guidance and
   dirty state too; stop rather than disturbing its work or an active operation.
3. If the source needs rebasing, follow [rebase](../rebase/SKILL.md) onto that
   exact local target. Do not rewrite shared or deployed history without explicit
   authorization; if a fast-forward cannot safely be prepared, report the blocker.
   Run affected checks and return material changes to human review before merging.
4. By default, run `git merge --ff-only <source>` from the clean target checkout.
   If it has no checkout, switch a clean checkout to that exact target with Git
   or Worktrunk after inspecting switch hooks. Recheck source/target SHAs before
   merging; if either moved, reassess instead of merging an unreviewed revision.
   Do not use bare `wt merge`, which can stage, commit, squash, and remove work.
5. Only for explicitly requested Workmux/tmux, inspect local Workmux help and
   configuration, then use its merge path with the exact `--into <target>` and
   retention/hook options. If it cannot preserve the no-auto-commit boundary,
   use the native Git path or report the limitation; do not silently squash.
6. Verify the target contains the source tip and inspect resulting branch and
   worktree state. Report source/result SHAs, exact target, retained or requested
   cleanup, checks, and blockers. Do not push.
