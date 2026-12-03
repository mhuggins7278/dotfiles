---
name: review-worktrees
description: Review assembled local implementation changes in Plannotator, including multiple worktrees, and address returned human feedback. Use after an implementation handoff or when the user asks for local worktree review; publication is a separate request.
---

# Local Worktree Review

Own the human-review handoff between `/workon` and `/commit`. Use `plannotator-review`
for the review interface and CLI behavior. Run the review yourself, wait for the
decision, and handle feedback in the same conversation.

## Prepare the review

1. Resolve the affected worktrees from the request or implementation handoff.
   Inspect their current status and applicable instructions. Preserve unrelated
   work, and include intended new files as well as tracked changes.
2. Resolve each intended merge target. Honor an explicit target such as
   `uat-cleanup`; otherwise use the repository's default branch. Compare the
   lane against that target before review. Investigate unrelated commits or
   incompatible base changes rather than presenting them as part of the ticket.
3. Pin the comparison to a commit and identify the intended files and exclusions.
   A review may include committed, staged, unstaged, and untracked changes.
   Do not stage files just to make them visible. Exclude known pre-existing work
   by explicit path, not by a blanket rule such as ignoring every lockfile.
4. Give a short walkthrough: requested behavior, repository dependencies, merge
   targets, checks, and remaining acceptance gaps. Keep the review scoped to the
   requested implementation.

For one cleanly scoped worktree, open it directly with
`plannotator review --base <comparison-commit> <worktree>`. If unrelated changes
need excluding, or multiple worktrees need one assembled review, use the bundle
below. A static bundle has repository-prefixed paths and includes new files,
but does not provide live worktree navigation or staging controls.

## Assemble a scoped bundle

Write a temporary JSON manifest outside the repositories:

```json
[
  {
    "name": "application",
    "path": "/absolute/path/to/application-worktree",
    "base": "<comparison-commit>",
    "exclude": ["path/to/pre-existing-user-change"]
  },
  {
    "name": "queries",
    "path": "/absolute/path/to/query-worktree",
    "base": "<comparison-commit>",
    "include": ["service/catalog.mustache", "service/candidates.mustache"]
  }
]
```

Names must be unique, simple repository labels. `base` is required. `include`
defaults to the whole worktree; `exclude` defaults to empty. Use the inventory
to choose paths. Keep this manifest for the feedback loop so paths and bases
stay consistent. The exporter reads Git state without changing it and buffers
the whole patch before emitting it.

Run with a long timeout, using this skill directory's exporter:

```bash
set -o pipefail
python3 ~/.dotfiles/config/ai/skills/review-worktrees/scripts/worktree-diff.py \
  /absolute/temp/review-worktrees.json | \
  plannotator review --patch-file - --json
```

For each annotation, map its repository label back to the manifest worktree.
If an automated comment names another checkout, verify against the reviewed
worktree; do not edit an inferred main checkout.

## Handle the decision

- **Annotated:** inspect the submitted findings against code and the ticket.
  Give each a concise verdict: Confirmed, Partly, Not a bug, or Intended, with
  evidence and whether the issue was introduced, pre-existing, or deliberate.
  A suggested fix can be wrong even when the inconsistency is real; prefer
  removing unintended scope over expanding the feature. Respect feedback that
  requests discussion before edits. Once fixes are authorized, address them in
  the named worktrees, reuse existing workers when appropriate, run affected
  checks, and reopen the review with an updated bundle.
- **Approved:** acknowledge approval and summarize revisions, checks, and any
  remaining gaps. Approval-with-notes is guidance, not a blocking change request.
   Record the approved scope, comparison base, and staged tree (`git write-tree`)
   when the reviewed content matches the index. Do not claim staged approval for
   a bundle that also includes unstaged or committed differences. A subsequent
   commit or PR publication request may act on the approved staged diff through
   the corresponding workflow.
- **Dismissed:** report that the review ended without approval. Preserve the
  work and await the next instruction.

Treat automated suggestions as review input, not verified defects or authority
to change scope. Review only the incoming findings during feedback validation.
Approval belongs to the reviewed diff and comparison base; regenerate the
review when either changes materially. Never commit, push, publish a PR, or
merge merely because the reviewer approved.
