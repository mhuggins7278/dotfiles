---
name: glg-localdev
description: Run a GLG app or selected Epiquery template worktree locally through GLgroup, and execute templates against local Epiquery. Use to test template or caller changes locally.
---

# GLG Local Development

Use the harness to mount a selected `epiquery-templates` worktree into local
Epiquery, host an app worktree, and run templates read-only.

```bash
HARNESS="$HOME/.agents/skills/glg-localdev/scripts/localdev-harness.mjs"
node "$HARNESS" --help
node "$HARNESS" status --pretty
node "$HARNESS" epiquery ensure --templates-dir "$TEMPLATES_WORKTREE" \
  --compose-root "$HOME/github/glg/streamliner"
node "$HARNESS" epiquery query --connection <name> --template <path>
```

Run `status` first; the local stack is shared, so use `--replace` only when you
mean to take over the active template mount. After testing, mount the default
`~/github/glg/epiquery-templates` again. A process or route responding is
readiness only; 401/403 do not prove a feature works. Use the connection's
configured name (often lowercase). SQL writes need explicit authorization, and
secret values and customer rows stay out of reports.

See [harness details](references/harness.md) for host mode, Epiquery mounts,
query guards and cleanup.
