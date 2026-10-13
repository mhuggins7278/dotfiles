# AI Configuration

The shared policy is intentionally concise because it is loaded into every
OpenCode session. Detailed, conditional guidance belongs in the relevant
workflow, skill, agent, or repository instructions.

Shared agent skills live in `skills/` and are linked to `~/.agents/skills/`,
which Codex and OpenCode both discover. Claude's skill directory links to the
same sources; do not install competing copies of the shared workflow skills.

## Everyday coding

| Entry point | Outcome |
| --- | --- |
| `/workon` or gh-dash `F` | Implement, check, stage, stop |
| `/review-worktrees` or Plannotator | Human review and feedback; no commit |
| `/commit` | Commit the unchanged, approved staged diff |
| `/pr` | Push and create/update the PR for committed work |
| `/review` or gh-dash `C` | Read-only code/PR review; submit only when requested |

Planning commands (`/grill`, `/spec`, `/tickets`) and specialist skills are
optional. Parallel lanes use `workmux`; `worktree` and `coordinator` remain
thin compatibility aliases. `open-pr` aliases `pr`'s browser option.

## Ownership and checks

- Universal rules: `global-policy.md`, mirrored inline into OpenCode's
  `AGENTS.md` so they are always loaded. The skill audit checks alignment.
- Procedures: shared skills. Commands select them without copying their rules.
- Specialized tools/permissions: agents. Launch profiles are not OpenCode agents.
- Acceptance scenarios and reusable test fixtures: `evals/`. Retired migration
  agents, plugins, and installed skill copies are removed, not maintained.

Run `python3 config/opencode/scripts/audit-skills.py` from the repository root
to check skill entries, local links, policy alignment, and duplicate JSON keys.
Use `ansible-playbook --check --diff ansible/dotfiles.yml --tags skills` before
applying skill-link changes. Never force-replace a real installed skill directory;
inspect it and obtain permission before removing it.

The policy is a local adaptation of the [Clanker Constitution
v2026.08.11](https://github.com/kenn-io/constitution/tree/v2026.08.11), by Wes
McKinney and Kenn Software LLC, licensed under [CC BY
4.0](https://creativecommons.org/licenses/by/4.0/).
