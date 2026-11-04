# Harness: host mode and Epiquery template queries

## Explicit Host Mode

From a GLG application worktree:

```bash
node "$HARNESS" project ensure --root "$(git rev-parse --show-toplevel)" --pretty
```

For Streamliner, add `--compose-root "$HOME/github/glg/streamliner"` to use its
existing Compose project while keeping the configured `gds.clusterconfig.dev`
path for GLG secrets. The harness runs GLG CLI operations from the selected
Compose root so it preserves that project context.

This resolves project metadata, generates the central Compose file when
missing, registers the project through native `glgroup localdev host-app`,
starts the localdev stack, reuses a matching process or starts the configured
project command, and verifies the generated service and route.

Known project metadata lives in the [project registry](projects.json).
An optional project-local `.glg-localdev.json` overrides the registry. Explicit
flags override both:

```bash
node "$HARNESS" project ensure \
  --root "$PWD" \
  --service example-api \
  --port 3000 \
  --security-mode verifiedSession \
  --command-json '["npm","run","dev"]'
```

When metadata is missing, inspect tracked project scripts, environment loading,
and matching GDS orders. Do not guess a port, service variant, UI/API target, or
security mode. Pass resolved values explicitly; ask only when tracked evidence
does not settle the choice.

`--no-start` reuses only a harness-owned process with unchanged checkout,
command and process identity. Listener CWD alone is insufficient; stale or
external listeners require explicit inspection before restart. The harness never kills a process it did not
start and fails on an unrelated port owner.

## Epiquery Template Checkout

### Automated validation instance

Use the **public security mode** of `epi-general-internal` for automated template
and caller validations. Both its service and nginx proxy must declare
`SECURITY_MODE=public`, and `/diagnostic` must report `aclsEnabled: DISABLED`.
The instance named `epi-general` is authentication-protected and is not the
automated query target. No interactive browser session or session-cookie file
should be needed for the validation queries themselves; cold-start AWS SSO for
secret hydration is a separate setup step.

The harness checks this configuration before declaring readiness and rechecks
it before sending queries. `validationInstance` records the verified instance
and mode in the result. Cached state targeting the authenticated endpoint is
rejected with `EPIQUERY_VALIDATION_INSTANCE_MISMATCH`; enabled or unknown auth
settings are rejected with `EPIQUERY_VALIDATION_AUTH_ENABLED`. These guards do
not change instance security settings or authorize SQL writes.

Mount the stable `~/github/glg/epiquery-templates` checkout into both configured
local Epiquery services. Create and switch to the issue branch in this checkout;
do not create a Worktrunk worktree for template changes. Keeping this path stable
avoids Docker bind-mount changes between editing and validation:

```bash
node "$HARNESS" epiquery ensure \
  --templates-dir "$HOME/github/glg/epiquery-templates" \
  --compose-root "$HOME/github/glg/streamliner" \
  --pretty
```

When validating templates used by Streamliner, also pass
`--compose-root "$HOME/github/glg/streamliner"`. Cold startup calls `glgroup
localdev up` from that Compose root and passes the configured
`gds.clusterconfig.dev` as the headquarters path for secret hydration. Warm
switches reuse the same service containers' configured credentials.

The harness writes an untracked override in its cache and uses the base,
repository, and generated overrides. If both Epiquery instances are running, a
template-only switch recreates just those services, preserving their exact
images and environment values. Existing credentials pass through Compose stdin
only, with dollar signs escaped for interpolation; values are neither logged
nor written to the override. Cold startup uses `glgroup` and needs AWS SSO.
The harness verifies both Docker bind mounts and waits for the internal
Epiquery diagnostic. Its result records the selected
checkout's branch, commit, dirty files, and fingerprint. `status` reports the
current checkout, whether it changed since ensure, and whether both running
containers still mount that exact path. Every non-dry-run query checks the
checkout fingerprint and live container mounts before sending the request, so a
main-checkout fallback cannot be mistaken for an issue-branch result. If
replacement setup fails, the harness attempts to restore the prior mount; inspect
`status` before retrying if recovery itself fails.

Ensure also reloads both Epiquery nginx proxies after checking their active
configuration, including when finalizing already-mounted containers. It verifies
the internal routed `/connections` list against the intended service's direct
connection names and drivers. It also checks the public route when accessible.
This catches stale DNS routing; a healthy diagnostic alone does not prove route
identity. Each result is recorded in `routeChecks`.
Connection probes retry during service startup rather than failing on the first
request before a recreated container is listening.

The public route may legitimately require sign-in. Without credentials, its
401/403 or Bounce redirect is recorded as `authentication-required`; it does not
block queries through the verified internal route, and does not count as public
feature verification. To require the authenticated public check, set
`GLG_LOCALDEV_READINESS_HEADERS_FILE` to a protected external curl-header file.
Rejected credentials fail immediately with `EPIQUERY_AUTH_REQUIRED`. Header
values are not recorded. Harness Epiquery requests ignore `.curlrc`, so a global
redirect-following option cannot hide the original authentication response.

Detached `glgroup localdev up` can retain its SSO browser wait after updating
Compose. Epiquery startup waits for the requested mounts to be running, then
validates routes and the diagnostic. It terminates only its own startup process
group after completion or failure; it does not wait for the browser to close.
Startup is bounded by the readiness timeout (with a five-second minimum for
process startup), and a failed CLI is not treated as successful readiness.

The localdev stack is shared state. Run `status` first; use `--replace` only when
the current task intentionally takes over the active template mount. After an
ensure, run the template query before changing that checkout. If its branch or
working files change, the query fails with `EPIQUERY_CHECKOUT_CHANGED`; run
`epiquery ensure` again to bind and record the current checkout before querying.

Execute a template with a JSON POST body:

```bash
node "$HARNESS" epiquery query \
  --connection GLGLIVE \
  --template path/to/getThing.sql \
  --params-json '{"id":123}'
```

Successful query output includes the exact checkout identity used for the
validation. For a template issue, preserve that output alongside the query
parameters (without sensitive values) and report any caller-level app check
separately; a healthy diagnostic or matching mount alone does not prove the
template result. Use the connection object's configured `name`; an environment
variable alias listed in `CONNECTIONS` can differ in case or value. If Epiquery
reports that a connection cannot be found, inspect that configured name rather
than retrying guessed spellings.

The helper treats errors embedded in HTTP 200 responses as failures. It blocks
templates containing write or DDL statements and fails closed for legacy
`.mustache` templates unless `--allow-write` is passed; only pass that flag
after explicit authorization. Use `--summary-only` when rows are unnecessary,
and do not quote customer or personal data in reports.

To test an application against template changes, ensure Epiquery first using
the stable templates checkout on its issue branch and then ensure the
application using its issue worktree. Project startup automatically includes
the active harness Epiquery override. Confirm the reported process root matches
the app worktree and include the actual caller-level result when its contract
changed.

## State And Cleanup

```bash
node "$HARNESS" status --pretty
node "$HARNESS" project stop --root "$PROJECT_ROOT" --pretty
node "$HARNESS" epiquery stop --pretty
```

Project cleanup stops only a harness-owned process and its host-app sidecar.
Epiquery cleanup stops the two harness-configured Epiquery services and removes
the generated override and state. Neither cleanup path removes Docker volumes,
prunes images, changes Git state, or runs the existing Streamliner bootstrap.

Use `--dry-run` before a new or uncertain setup. Dry runs emit planned commands
as JSON and do not create state. Local container/process changes are permitted
when they are necessary to fulfill the user's local testing request; commits,
pushes, deployments, database writes, and other external mutations retain their
normal authorization boundaries.

Report the evidence actually obtained. A host process and route response are
readiness only. Feature completion needs normal authenticated acceptance checks
and caller behavior; integrated sessions also require verified default cleanup.
