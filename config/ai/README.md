# AI Configuration

The shared policy is intentionally concise because it is loaded into every
OpenCode session. Detailed, conditional guidance belongs in the relevant
workflow, skill, agent, or repository instructions.

Shared agent skills live in `skills/` and are linked to `~/.agents/skills/`,
which Codex and OpenCode both discover. Claude's skill directory links to the
same sources. OpenCode also registers the source directory explicitly, so new
managed skills do not depend on an already-applied compatibility link.
`skill-overrides.json` documents intentional vendor overrides; vendor originals
remain untouched. Do not edit synced bundles or maintain divergent standalone
copies of a managed skill.

## Everyday coding

| Entry point | Outcome |
| --- | --- |
| `/workon` or gh-dash `F` | Implement, check, stage, stop |
| `/review-worktrees` or Plannotator | Human review and feedback; no commit |
| `/commit` | Commit the unchanged, approved staged diff |
| `/pr` | Push and create/update the PR for committed work |
| `/review` or gh-dash `C` | Read-only code/PR review; submit only when requested |

Keep one main coordinating session per parent outcome, including cross-repository
changes. `coordinator` delegates implementation and technical review to stronger
workers; it owns scope, dependencies, integration, evidence, and handoff. OpenCode
uses `ticket-worker` and read-only `reporter`; other harnesses select equivalent
native capabilities. Group coupled work under one worker rather than creating a
worker per issue or repository mechanically. Leaf `/workon` tasks remain direct. Optional
independent terminal lanes use Rex with Worktrunk; explicit tmux lanes use
Workmux. `worktree` routes isolated dispatch to those workflows. Planning
commands (`/grill`, `/spec`, `/tickets`) and specialist skills are optional.
`open-pr` aliases `pr`'s browser option.

## Ownership and checks

- Universal rules: `global-policy.md`, mirrored inline into OpenCode's
  `AGENTS.md` so they are always loaded. The skill audit checks alignment.
- Procedures: shared skills. Commands select them without copying their rules.
- Specialized tools/permissions: agents. Launch profiles are not OpenCode agents.
- Acceptance scenarios and reusable test fixtures: `evals/`. Explicit source and
  runtime audits distinguish managed definitions from intentional vendor copies.
- Plannotator's plugin owns `/plannotator-{review,annotate,last}`. Repository
  commands ending in `-cli` are explicit shell fallbacks. The installer may
  recreate native-name compatibility wrappers; their bodies must match those
  fallbacks rather than introduce divergent custom command templates.

See [evals/README.md](evals/README.md) for source, installed, runtime, and behavior
checks. Source validation alone does not prove a skill is registered or invoked.

Preview skill links with
`ansible-playbook --check --diff ansible/dotfiles.yml --tags skills` before
applying that focused tag. Conflicting installed directories are preserved by
default. After inspecting them and obtaining replacement authorization, add
`-e agent_skills_backup_conflicts=true` to preview and apply: the sync helper
archives them under `~/.local/state/dotfiles/skill-backups/` before linking the
managed sources. It never deletes vendor bundles or unrelated skills.

The policy is a local adaptation of the [Clanker Constitution
v2026.08.11](https://github.com/kenn-io/constitution/tree/v2026.08.11), by Wes
McKinney and Kenn Software LLC, licensed under [CC BY
4.0](https://creativecommons.org/licenses/by/4.0/).
