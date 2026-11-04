---
name: workmux
description: Manage Workmux worktrees and tmux-based agent lanes when the user requests Workmux or tmux. Use for its lifecycle, CLI, dispatch, or coordination; ordinary implementation stays in workon.
---

# Workmux: Isolation and Optional Parallel Work

Use Workmux for branch, filesystem, tmux, and agent-process isolation when the
user requests that workflow. The default parallel worktree workflow is
[rex-worktrunk](../rex-worktrunk/SKILL.md). Consult local `workmux --help` and
the subcommand's `--help` instead of maintaining a second CLI manual here.

## Choose the requested operation

- **Lifecycle or syntax:** inspect local help and current config/state.
- **Dispatch and stop:** load [dispatch](references/dispatch.md), launch the
  requested tasks, and report lanes and branches.
- **Dispatch and monitor:** also load [coordination](references/coordination.md)
  and track each lane through a verified review handoff.
- **Ordinary implementation:** use [workon](../workon/SKILL.md).

The `worktree` entry point routes isolated dispatch to `rex-worktrunk`, and
explicit tmux requests here. `coordinator` keeps delivery in the main session
unless independent terminal lanes are useful or requested.

## Operating boundaries

Run lifecycle commands from the target repository. Reuse supplied lanes. A
handle identifies a worktree; cross-project agent commands can use
`project:handle` to disambiguate. Status values `working`, `waiting`, and `done`
describe process activity, not accepted or verified work.

For filesystem isolation without an agent in a tmux workflow, use
`workmux add <branch> --headless --json`; it provisions but does not launch an
agent. Worktrees persist until removed. `workmux close` closes the UI but keeps
the branch and worktree. Check current help before destructive lifecycle actions.

Finishing PR work uses staged human review, [commit](../commit/SKILL.md), then
[pr](../pr/SKILL.md). Do not use a local Workmux merge for PR delivery. Clean up
only after the remote merge is verified and removal is authorized; check for
uncommitted work before removal. Explicit local merges use [merge](../merge/SKILL.md).

## Configuration ownership

Repository sources own the global config, launchers, and status plugin under
`config/workmux` and `config/opencode`. Project `.workmux.yaml` can override
global config; inspect both and use `workmux config reference` when needed.
Do not run `workmux setup --skills`: upstream copies conflict with shared
workflow skills. OpenCode commands choose the workflow and model; Workmux launch
profiles only start the client.
