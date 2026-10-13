---
name: merge
description: Merge an already committed branch locally using Workmux. Use only when the user explicitly requests a local merge; PR delivery uses pr.
disable-model-invocation: true
allowed-tools: Read, Bash, Glob, Grep
---

**Arguments:** `$ARGUMENTS`

Merge the already committed current branch through Workmux. Invocation
authorizes the local rebase and merge, not a commit or PR publication.
For ordinary delivery use `pr`, not a local merge.

Recognize `--keep`/`-k` to retain the worktree and window after the merge.
Recognize `--no-verify`/`-n` only when explicitly supplied; otherwise never
skip hooks.

1. Inspect status and the intended branch diff. If the worktree is dirty, stop;
   use [commit](../commit/SKILL.md) for reviewed task changes, and preserve
   unrelated work. Do not stage, stash, or auto-commit to enable a merge.
2. Establish the reviewed branch and intended local target. If scope or target
   is unclear, stop and ask.
3. Honor a supplied target; otherwise resolve the configured Workmux base with
    `git config --local --get "branch.$(git branch --show-current).workmux-base"`,
   or inspect Workmux's configured main branch. Ask if no target is established
   rather than assuming `main`. Do not fetch. Rebase onto that local target.
4. If conflicts occur, follow `resolving-merge-conflicts` and preserve both
   branches' intent. Ask if intent is unclear. Continue the rebase once safely
   resolved as part of this explicitly requested merge workflow. Run affected
   checks and return materially changed code to human review before merging.
5. Run `workmux merge --into <target> --rebase --notification`, adding `--keep`
   only when requested and `--no-verify` only when explicitly requested.
6. Verify the resulting branch/worktree state and report the commit, merge
   target, cleanup behavior, and any checks or blockers.
