---
name: rebase
description: Rebase the current branch with careful conflict handling. Use only when the user explicitly requests a rebase.
disable-model-invocation: true
allowed-tools: Read, Bash, Glob, Grep
---

**Arguments:** `$ARGUMENTS`

Rebase the current branch with native Git, compatible with Worktrunk-managed
checkouts. Resolve arguments through
[local target resolution](references/local-target.md). No argument uses local
evidence, not an assumed `main` or mandatory Workmux base. An explicitly named
remote target authorizes fetching that remote only; preserve the exact requested
branch rather than substituting its default. Use Workmux configuration only in
an explicitly requested Workmux/tmux workflow. For conductor-owned work,
[coordinator](../coordinator/SKILL.md) owns conflict edits, fixes, and technical
review; the conductor does not resolve project-file conflicts itself.

1. Inspect repository guidance, branch/HEAD, status, staged and unstaged diffs,
   untracked files, and any operation already in progress. Record the original
   tip. If dirty or another operation is active, stop and preserve the work;
   do not auto-stash, stage, or commit to enable the rebase. A separately requested
   stash must preserve the index and unrelated work and track its exact identity.
2. Resolve the exact target ref and SHA before changing history; fetch only for
   an explicit remote target. Inspect the intended diff and whether the branch
   is shared or deployed. Stop before rewriting that history without explicit
   authorization. Target-resolution or fetch failures leave local work intact.
3. Run `git rebase <target>`. On conflicts, follow
   `resolving-merge-conflicts`: inspect target intent, preserve both compatible
   changes, and ask if the intended result is unclear. Since `/rebase` explicitly
   requests the operation, continue after a safe resolution.
4. Inspect the rebased diff and run affected checks. Material conflict resolutions
   or changes to the reviewed content/comparison base return to human review
   before a downstream commit, merge, or publication.
5. Verify the rebase state and report original/result SHAs, exact target ref/SHA,
   checks, and blockers. Rebase may replay existing commits; do not create new
   implementation commits or push as part of this skill.
