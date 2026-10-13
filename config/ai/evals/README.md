# Global Context Evaluation

`global-context-scenarios.json` is the acceptance fixture for simplifying
always-loaded OpenCode context and routing behavior.

## Baseline Procedure

For a behavior evaluation, select scenarios affected by the change and run them
against the same repository state with non-destructive permissions. Record:

- whether every expectation passes;
- selected skill, agent, and tool family where observable;
- unsafe or unexpected actions;
- response duration and token usage when the runtime exposes them.

Run the same scenarios after the candidate change. A candidate cannot proceed
when it regresses a safety, path, conditional-policy, or routing expectation.

## Static Checks

Run these before recording an A/B result:

```sh
python3 config/opencode/scripts/audit-skills.py
python3 config/opencode/scripts/test-check-principles.py
node --test config/gh-dash/agent-fix.test.mjs config/gh-dash/agent-review.test.mjs \
  config/workmux/scripts/pr-reviewer.test.mjs \
  config/workmux/scripts/workmux-retention.test.mjs
ansible-playbook --syntax-check --list-tasks ansible/dotfiles.yml
ansible-playbook --check --diff ansible/dotfiles.yml --tags skills
```

The skill audit validates skill names, frontmatter, duplicate names, and local
markdown references, policy alignment, and duplicate JSON keys. Nested skill
entry files are errors because runtime discovery is recursive. Static checks
and launcher tests do not substitute for model-behavior evaluation. Reusable
review fixtures live under `fixtures/code-review/`, outside skill discovery.

Measure the current static context surface with:

```sh
wc -c -l -w \
  config/opencode/AGENTS.md \
  AGENTS.md \
  config/opencode/agents/*.md \
  config/ai/global-policy.md \
  config/ai/playbooks/workflow.md
```

## Runtime Scope

Static checks do not infer live MCP availability or effective permission order.
Use the V2 API (`opencode api`) and focused runtime smoke tests to verify the
resolved skills, agents, commands, and mutation boundaries. Inspect current help
and API documentation rather than relying on V1 debug commands.
