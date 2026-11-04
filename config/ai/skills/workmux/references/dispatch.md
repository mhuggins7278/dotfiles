# Dispatch Isolated Tasks

Use only for explicitly requested worktree dispatch. Prepare prompts and launch
lanes; do not implement their tasks in the dispatch session. For an epic, keep
dependent work together and launch independent work from the agreed delivery
base. Reuse existing delivery lanes when possible.

1. Resolve the target repository and merge target from supplied context. Ask only
   if a consequential missing detail cannot be resolved safely.
2. Write all prompts before launching. Include the full task and conversation
   context, acceptance criteria, absolute worktree path when known, owned files,
   interfaces, dependencies, focused checks, and a no-commit implementation
   boundary. Pass requested skills through rather than copying their procedures.
3. Preserve supplied absolute attachment and repository paths. A coherent task
   may span repositories in one worker session. Prepare a Git worktree per
   repository only when isolation is needed, and give the worker every path and
   ownership boundary; another repository does not require another worker.
4. Consult `workmux add --help`, then launch in the background, for example:

   ```bash
   workmux add <branch> -b -P <prompt-file> --base <delivery-base>
   ```

5. Report handles, paths, branches, and whether ongoing monitoring was requested.
   Dispatch-only work ends here; managed runs continue with coordination.

## Placement and explicit flags

- Run from the target repository, not the coordinator's repository.
- When a specific tmux placement matters, use the supplied or established
  `--parent-session <session>` with window mode. Ask if unknown rather than
  inferring it. Workmux creates a missing parent; do not create it manually.
- `--target-name` changes the multiplexer target name, not repository selection.
- Pass an explicitly supplied `-a`/`--agent` as the Workmux agent/profile option,
  not as prompt text. It selects a launcher, not an arbitrary model ID.
- With `--fork`, tell the child that inherited dispatch instructions are history
  and that it must implement directly in its lane, not dispatch recursively.
- An explicit merge request uses the `merge` workflow only for already committed
  work. It does not let an implementation worker bypass staged review or commit.
