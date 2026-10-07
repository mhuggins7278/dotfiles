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

## Epiquery Worktrees

Mount the selected `glg/epiquery-templates` checkout into both configured local
Epiquery services. Use the issue's templates checkout/worktree path directly;
do not switch a shared main checkout to the issue branch:

```bash
node "$HARNESS" epiquery ensure \
  --templates-dir "$TEMPLATES_WORKTREE" \
  --compose-root "$HOME/github/glg/streamliner" \
  --pretty
```

When validating templates used by Streamliner, also pass
`--compose-root "$HOME/github/glg/streamliner"`. The harness calls `glgroup
localdev up` from that Compose root and passes the configured
`gds.clusterconfig.dev` as the headquarters path, so secrets are hydrated by
`glgroup` and it updates the same service containers that Streamliner owns.

The harness writes an untracked override in its cache, starts localdev with the
base, repository, and generated overrides, verifies both Docker bind mounts,
and waits for the internal Epiquery diagnostic. Its result records the selected
checkout's branch, commit, dirty files, and fingerprint. `status` reports the
current checkout, whether it changed since ensure, and whether both running
containers still mount that exact path. Every non-dry-run query checks the
checkout fingerprint and live container mounts before sending the request, so a
main-checkout fallback cannot be mistaken for an issue-branch result. If
replacement setup fails, the harness attempts to restore the prior mount; inspect
`status` before retrying if recovery itself fails.

Ensure also reloads both Epiquery nginx proxies after checking their active
configuration, including when finalizing already-mounted containers. It verifies
each routed `/connections` list against the intended service's direct list of
connection names and drivers. This catches stale DNS routing to the other
Epiquery instance; a healthy diagnostic alone does not prove route identity.
For the authenticated public route, set `GLG_LOCALDEV_READINESS_HEADERS_FILE`
to a protected external curl-header file when required. Values are not recorded.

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
the template issue worktree and then ensure the application using its issue
worktree. Project startup automatically includes the active harness Epiquery
override. Confirm the reported process root matches the app worktree and include
the actual caller-level result when its contract changed.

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
