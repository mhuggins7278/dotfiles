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
python3 config/opencode/scripts/test-audit-skills.py
python3 config/opencode/scripts/test-check-principles.py
python3 scripts/sync-agent-skills.test.py
node --test config/opencode/scripts/test-agent-permissions.mjs
node --test config/gh-dash/agent-fix.test.mjs config/gh-dash/agent-review.test.mjs \
  config/workmux/scripts/pr-reviewer.test.mjs \
  config/workmux/scripts/workmux-retention.test.mjs
ansible-playbook --syntax-check --list-tasks ansible/dotfiles.yml
ansible-playbook --check --diff ansible/dotfiles.yml --tags skills
```

The default skill audit is source-only and needs neither installed skills nor a
running OpenCode service. It validates managed names, frontmatter, duplicate
names, local Markdown references, mirrored policy alignment, duplicate JSON
keys, and the override manifest. Nested source entries and artifact directories
without `SKILL.md` are errors. Keep fixtures and evaluation output outside skill
discovery; reusable review fixtures live under `fixtures/code-review/`.

Measure the current static context surface with:

```sh
wc -c -l -w \
  config/opencode/AGENTS.md \
  AGENTS.md \
  config/opencode/agents/*.md \
  config/ai/global-policy.md \
  config/ai/playbooks/workflow.md
```

## Installed Inventory

```sh
python3 config/opencode/scripts/audit-skills.py --installed
```

This read-only check requires every managed skill's compatibility symlink in
both `~/.agents/skills` and `~/.claude/skills` to resolve to its source directory.
An explicit OpenCode source does not excuse missing compatibility links. It
also follows symlink directories and nested synced catalogs, reports the local
V2 discovery order (later sources win), and distinguishes same-target aliases,
identical copies, documented overrides, and unexpected differing definitions.
It uses the managed OpenCode config's explicit `skills` entries, not a complete
JSONC/config-merging reimplementation. Use runtime mode for effective config.

`config/ai/skill-overrides.json` records only intentional conflicting IDs:

```json
{
  "overrides": {
    "example": {
      "source": "config/ai/skills/example/SKILL.md",
      "shadowed": ["~/.claude/skills/synced/catalog/example/SKILL.md"],
      "reason": "Why this managed definition supersedes that installed copy."
    }
  }
}
```

Sources are repo-relative. Shadowed origins are exact entry-file paths, not
globs or blanket ID exemptions; symlink-equivalent paths are accepted. Every
differing origin must be documented and the managed definition must win.
Archived origins may no longer exist. The manifest does not authorize writes to
installed copies or excuse missing links.

## Runtime Registry and Agent Configuration

```sh
python3 config/opencode/scripts/audit-skills.py --installed --runtime
```

Runtime mode calls read-only V2 `opencode api get` endpoints with the repository's
explicit encoded `location[directory]` (override with `--location /absolute/path`).
CLI stdout goes to a temporary file to avoid large-response pipe truncation.
The check reads effective explicit sources, checks locally discovered IDs are
registered, requires every managed ID to select its source, and compares the
resolved path and SHA-256 of the registry body to the file without frontmatter.
Skills hidden from automatic invocation must still be registered. Built-in and
remote catalog IDs are not required to have local files.

Managed JSON and Markdown agent models, modes, and permission-rule order are
compared with `/api/agent`. Permission probes check last-match results for
representative resources from managed rules; this is not exhaustive glob or
authorization-engine verification. The small Markdown frontmatter reader
supports the repository's scalar fields and flat permission lists, failing on
unsupported permission syntax rather than silently skipping it. Missing host
dependencies, malformed/truncated responses, and wrong-location responses fail
with a blocker instead of passing. No runtime check applies configuration.

## Model-Behavior Evaluation

Neither source checks, installed inventory, nor a passing runtime registry prove
model behavior. Run the affected `global-context-scenarios.json` prompts against
the real candidate model/agent and record the observations listed above. Include
both positive triggers and near-miss requests, loaded skill/agent IDs, tool
attempts, and mutation/approval boundaries. Do not count fixture parsing or a
handwritten expected answer as a model evaluation.

These audits do not infer live MCP availability, validate every command, or
exercise external actions. Use focused non-destructive runtime smoke tests for
those boundaries, and record anything unavailable separately.

The opt-in conductor fixture runs real models in a disposable non-GLG repository:

```sh
python3 config/opencode/scripts/smoke-conductor.py       # preview only
python3 config/opencode/scripts/smoke-conductor.py --run # real model usage
python3 config/opencode/scripts/test-smoke-conductor.py # mocked collector tests
```

It records the parent and actual coding/reviewer child sessions, verifies their
models, checks that the conductor used no edit tools, runs the fixture tests,
and checks task-owned staging without a delivery commit. It also probes loading
a configured instruction file. It creates one synthetic baseline commit only
inside its temporary repository; no project branch or real GitHub issue is used.
Logs and session IDs are retained with the fixture for inspection. Shell command
lists are evidence to inspect, not proof of a filesystem sandbox. A timeout or
permission request is a reported blocker, not a passing delegation test.

Collect an existing fixture after its run finishes, without dispatching models,
resuming sessions, initializing Git, or making another baseline commit:

```sh
python3 config/opencode/scripts/smoke-conductor.py --collect /absolute/fixture-directory
```

Collection validates the saved session identity/location and original fixture
baseline, then fetches current parent/child exports. Parent model evidence comes
from every assistant message, not optional `Session.Info.model`; child configured
and actual models must remain Sol high. Completion requires successful, idle
sessions and final assistant `finish: stop` evidence. Interrupted or unfinished
runs remain non-passing. Only the two local fixture tests are rerun; protected
test/config files must match the baseline, only `total.mjs` may be staged, its
staged content must equal the working file, and no unstaged/untracked changes or
delivery commit are allowed. Results and exports stay in `artifacts/`; collection
does not wait for or resume a partial run.
