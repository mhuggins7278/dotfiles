---
name: rex-worktrunk
description: Create and coordinate optional independent OpenCode sessions in Rex with Worktrunk worktrees. Use for selected terminal lanes, dispatch, monitoring, or lifecycle; use Workmux when tmux is requested.
---

# Optional Rex sessions with Worktrunk worktrees

Use this workflow when independent terminal sessions are requested or selected
by [coordinator](../coordinator/SKILL.md) or [workon](../workon/SKILL.md). Ordinary
cross-repository work keeps one main session accountable; coordinator owns the
split between main-session coordination and native worker execution. That split
does not require terminal lanes or a worker per repository. Use Worktrunk (`wt`)
for Git worktree lifecycle, Rex for terminal sessions/tabs, and OpenCode for
implementation. Use Workmux only when tmux/Workmux is explicitly requested. Load
the shared Rex skill for CLI targeting, naming, and terminal inspection; consult
local `wt --help` for current syntax.

## Dispatch

1. Resolve every repository, parent ticket/epic, task, dependency, acceptance
   criterion, and delivery base before launching. Parallelize only independent
   tasks; keep dependent changes together or base them on an explicitly chosen
   dependency branch.
2. Prepare all worker prompts first. Include the scope and issue identities,
   acceptance criteria, absolute paths for every participating repository,
   owned files, shared interfaces, focused checks, and the no-commit staged-review
   boundary. A worker implements its assigned coherent task, which may span
   repositories; it must not recursively dispatch.
3. For each selected worker, choose its anchor repository and whether it needs
   file/branch isolation. When it does, run `rex-task` from that repository with
   the parent ticket number, branch, explicit base, and prompt file. This
   provisions/reuses the Worktrunk worktree, waits for setup hooks, and opens an
   OpenCode tab in Rex session `issue-<parent-number>`. Without isolation, use
   `opencode-session start` at the existing prepared checkout, then `rex-window`
   to open that exact session; a separate conversation does not need a worktree.
   Prepare any other needed repository branches/worktrees explicitly and include
   their paths in the same worker's prompt, not another worker merely for a repo.
4. Capture the returned repository, branch, base, absolute path, and Rex
   session/window/block IDs. Reuse matching sessions and tabs; do not create
   duplicates. If setup or launch fails, preserve the worktree and diagnostics.
5. For dispatch-only requests, report lanes and stop. Monitor only when asked.

Reuse the main session prepared by the issue-tree launcher; do not create a
second coordinator. Create separate sessions only for selected independently
managed tasks, not one per issue or repository. Give each worker a title containing
the fully qualified root issue and task identity so it can be reconciled later.
Before launching a coding lane, prefer OpenCode's `ticket-worker` profile, which
supports both native children and explicitly selected primary worker sessions.
Otherwise select an available primary coding profile with
coordinator's stronger-worker capability and boundaries; do not assume `build`
has that capability or pass a subagent-only profile as a primary. If none is
available, report the terminal-lane limitation and use a capable native worker
in the existing session instead. Do not launch a lower-tier coding fallback.
For isolated lanes, use `~/.dotfiles/scripts/rex-task` with
`--session-agent <coding-primary>`, `--session-title`, and
`--rex-session issue-<root-number>`.
For an existing checkout, use `~/.dotfiles/scripts/opencode-session start` with
`--title`, `--directory`, `--agent <coding-primary>`, and `--prompt-file`; capture
its session ID. Open it using `~/.dotfiles/scripts/rex-window` with `--session`,
`--tab`, `--cwd`, and `-- opencode --session <session-id>`. Resolve each repository's
remote and base rather than assuming `origin/main`; preserve dirty-work checks.

Use `~/.dotfiles/scripts/opencode-session list --search TEXT` to find existing
lanes, then `prompt <session-id> --prompt-file FILE`, `wait <session-id>`, and
`messages <session-id>` for exact-session coordination. Rex is the presentation
layer, not the worker communication protocol; do not send guessed terminal
keystrokes. If the wait API fails, inspect state/messages and report the
limitation instead of looping. The launcher never stages or commits changes,
merges branches, pushes, removes worktrees, or silently adds auto-approval flags.

## Monitor and hand off

- Use Rex status, `rex capture`, and process inspection for terminal activity;
  use `wt list --format=json` for Git/worktree state. Inspect evidence and diffs:
  `working`, `waiting`, or `done` describes process activity, not accepted work.
- Confirm each requested lane has the expected branch/base and directory.
  Review changed files and checks; send concrete failures back to the original
  lane and preserve its context.
- Identify workers by their full issue identity, OpenCode session ID, and
  worktree, not by a tab label alone. Reconcile existing sessions and worktrees
  after interruptions before launching anything new.
- Combine only task-owned changes. Stop at checked, staged, uncommitted changes
  for human review. Follow `workon`/`commit`/`pr` for the corresponding boundary.
- A parent Rex session may contain worktrees from multiple repositories. For an
  epic, any integration branch is per repository; record participating revisions
  and run cross-repository acceptance checks separately.

## Lifecycle and safety

- Keep implementation worktrees after an agent exits until delivery is reviewed
  and cleanup is explicitly wanted. PR-review worktrees are disposable: the
  review launcher removes its branch and worktree after OpenCode exits only when
  they remain clean and pinned to the fetched PR SHA; otherwise it retains them.
- Before removal, inspect dirty state, running processes, and delivery outcome.
  Never force-remove by default. `wt merge` can stage, commit/squash, rebase,
  merge, and remove a worktree; do not use it as an automatic task-completion
  command or for PR delivery.
- Git worktrees do not isolate ports, databases, credentials, or external
  services. Check project-specific resource needs before running workers
  concurrently. Do not copy ignored secrets into new worktrees without explicit
  project policy.
- Test reconnect/resume behavior rather than assuming tmux-style persistence.
  Inspect existing Rex sessions and tabs before reopening work.
