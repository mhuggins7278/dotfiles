---
name: worktree
description: Dispatch tasks into isolated Workmux worktrees. Use when the user
  explicitly asks to launch work in new worktrees; ordinary in-session
  delegation stays with native subagents.
---

Launch one or more tasks in new git worktrees using workmux.

Tasks: $ARGUMENTS

## Epic dispatch

For an epic, reuse existing delivery worktrees and create isolated workers only
when branches or overlapping changes need them, starting from the current
delivery branch (`--base <branch>`). Include the ticket, acceptance criteria,
agreed interfaces, checks and owned files in each prompt. Workers return changes;
the orchestrator integrates and publishes.

## Dispatch role

Prepare prompts and launch worktrees; do not implement delegated tasks in this
workflow. Use the conversation and supplied task context to write each prompt.
Do not inspect implementation code to fill gaps; re-read a referenced plan or
spec when its latest contents are needed. Ask only when a material detail is
missing and cannot be resolved from supplied context.

If tasks reference earlier conversation (e.g., "do option 2"), include all
relevant context in each prompt you write.

For each task:

1. Generate a short, descriptive worktree name (2-4 words, kebab-case)
2. Write a detailed implementation prompt to a temp file

The prompt file should:

- Include the full task description
- Use relative paths for files inside the repository, since each worktree has
  its own root directory
- Preserve user-provided attachment paths verbatim, including absolute paths to
  screenshots or other files outside the repository, and tell the agent to
  inspect them
- Be specific about what the agent should accomplish

After all prompts are ready, create the requested worktrees with
`workmux add <worktree-name> -b -P <temp-file>`. Report the resulting worktrees
and branches; the dispatch workflow ends there.

## Skill delegation

When the user specifies a skill, include it and any provided flags in the
prompt instead of duplicating that skill's procedure.

## Flags

**`-a <model>` / `--agent <model>`**: Select the agent for the worktree. Remove
this flag and its value from the task description, and pass them to every
`workmux add` command as `--agent <model>`. This flag configures workmux and must
not appear in the implementation prompt.

For example, `/worktree -a gemini implement feature X` runs:

```bash
workmux add feature-x -b -P <prompt-file> --agent gemini
```

**`--fork`**: When passed, add `--fork` to the `workmux add` command. This copies
the current conversation into the new worktree so the agent resumes with full
context of what was discussed. Useful when the current conversation has built up
context that the new worktree agent needs.

When `--fork` is used, prepend this to the prompt file so the forked agent does
not recursively dispatch more worktrees:

```
You are now running INSIDE a git worktree created by the /worktree skill. The
prior conversation context (including any /worktree dispatch instructions) is
ancestry only. Do NOT invoke the /worktree skill, do NOT run `workmux add`, and
do NOT create further worktrees. Your job is to implement the task below
directly in this worktree.
```

## Cross-project dispatch

If the task mentions another repository, absolute project path, or work that
clearly spans multiple repositories, adapt the dispatch to the target project
instead of assuming the current repository.

For each target project:

1. Use the project path provided by the user or already present in the
   conversation; do not search for another repository.
2. When placement in a specific tmux session matters, use the session provided
   or already known. If it is unknown, ask instead of inferring it from the
   repository name. Workmux creates a missing parent session.
3. Run `workmux add` from the target project and pass
   `--parent-session <session>` when needed. Do not create the session manually.

```bash
# Run with the command working directory set to <project-path>
workmux add <worktree-name> -b -P <prompt-file> \
  --parent-session <session>
```

If a task touches both the current repository and another repository, create one
prompt and worktree per repository. Each prompt should explain the cross-repo
context and reference the other repository by absolute path when useful, but the
agent assigned to a repository should make changes only in its own worktree
unless the user explicitly asks for a different arrangement.

If the user's request does not provide enough information to identify the target
project path or session name, ask for clarification instead of searching.

For command options beyond this dispatch pattern, use the `workmux` skill.
