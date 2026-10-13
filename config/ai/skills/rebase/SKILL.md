---
name: rebase
description: Rebase the current branch with careful conflict handling. Use only when the user explicitly requests a rebase.
disable-model-invocation: true
allowed-tools: Read, Bash, Glob, Grep
---

**Arguments:** `$ARGUMENTS`

Rebase the current branch. Arguments select the target:

- No argument: the branch's configured Workmux base; fall back to local `main`.
- `origin`: fetch origin and rebase onto `origin/main`.
- `origin/branch`: fetch that remote, then rebase onto the named remote branch.
- `branch`: rebase onto that local branch without fetching.

1. Check status and inspect staged, unstaged, and untracked changes. If dirty,
   stash with `git stash push --include-untracked -m "workmux rebase"`; record
   whether this invocation created the stash. Never alter an existing stash.
   Stop if stashing fails.
2. Resolve the target. For a remote target, run `git fetch <remote>`. If fetch
   or target resolution fails before rebasing, restore only the stash created
   here before stopping.
3. Run `git rebase <target>`. On conflicts, follow
   `resolving-merge-conflicts`: inspect target intent, preserve both compatible
   changes, and ask if the intended result is unclear. Since `/rebase` explicitly
   requests the operation, continue after a safe resolution.
4. Restore a stash created in step 1 only after the rebase succeeds, using
   `git stash pop --index`. If restoration conflicts, preserve the stash and
   report the affected files; do not discard or overwrite it.
5. Verify the rebase state and report the target, result, restored-stash state,
   and any checks or blockers. Do not commit or push as part of this skill.
