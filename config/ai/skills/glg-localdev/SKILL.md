---
name: glg-localdev
description: Run a GLG app locally through GLgroup, and test Epiquery template or caller changes against local Epiquery. Use for local app, template, or caller validation.
---

# GLG Local Development

Use the harness to mount the stable `~/github/glg/epiquery-templates` checkout
into local Epiquery, host an app worktree, and run templates read-only. Create
and switch to an issue branch in that checkout before editing; do not create a
Worktrunk worktree for template changes. Keep the checkout path stable so the
Docker bind mount does not need to be repointed.

Automated template and caller validations must use a **public, auth-free Epiquery
instance**: `epi-general-internal`, with `SECURITY_MODE=public` and its diagnostic
reporting `aclsEnabled: DISABLED`. Here public describes the security mode, not
the authenticated instance named `epi-general`. The harness verifies this mode
before readiness and query execution; a mismatch fails rather than changing
authentication settings or switching endpoints silently.

```bash
HARNESS="$HOME/.agents/skills/glg-localdev/scripts/localdev-harness.mjs"
node "$HARNESS" --help
node "$HARNESS" status --pretty
node "$HARNESS" epiquery ensure \
  --templates-dir "$HOME/github/glg/epiquery-templates" \
  --compose-root "$HOME/github/glg/streamliner"
node "$HARNESS" epiquery query --connection <name> --template <path>
```

Run `status` first; the local stack is shared, so use `--replace` only when you
mean to take over the active template mount. After testing, leave the stable
checkout mounted; switch its Git branch only when the checkout is clean and no
query is running. A process or route responding is readiness only; 401/403 do
not prove a feature works. Use the connection's
configured name (often lowercase). SQL writes need explicit authorization, and
secret values and customer rows stay out of reports.

`routeChecks` distinguishes verified internal readiness from public sign-in.
Public `authentication-required` does not block internal template queries; it
is not proof of authenticated public behavior. Supply
`GLG_LOCALDEV_READINESS_HEADERS_FILE` when that public check is needed.

See [harness details](references/harness.md) for host mode, Epiquery mounts,
query guards and cleanup.
