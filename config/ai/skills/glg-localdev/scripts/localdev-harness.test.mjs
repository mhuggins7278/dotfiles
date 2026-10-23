import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

import {
  buildEpiqueryUrl,
  buildEpiqueryEnsurePlan,
  buildProjectEnsurePlan,
  containsSqlMutation,
  findEpiqueryErrors,
  inspectTemplatesCheckout,
  isAcceptableRouteStatus,
  mergeProjectConfig,
  normalizeRepositorySlug,
  parseCurlResponse,
  parseEpiqueryBody,
  renderEpiqueryOverride,
  requiresWriteAuthorization,
} from "./localdev-harness.mjs"

test("normalizes supported GitHub repository URLs", () => {
  assert.equal(
    normalizeRepositorySlug("git@github.com:glg/consultations-api.git"),
    "glg/consultations-api",
  )
  assert.equal(
    normalizeRepositorySlug("https://github.com/glg/prism.git"),
    "glg/prism",
  )
  assert.equal(
    normalizeRepositorySlug("ssh://git@github.com/glg/settings-api.git"),
    "glg/settings-api",
  )
})

test("rejects repository URLs outside GitHub", () => {
  assert.equal(normalizeRepositorySlug("git@gitlab.com:glg/prism.git"), null)
})

test("explicit project metadata overrides the registry", () => {
  const resolved = mergeProjectConfig(
    {
      service: "prism",
      port: 8700,
      securityMode: "verifiedSession",
      command: ["npm", "run", "dev"],
    },
    {
      port: 8800,
      command: ["npm", "run", "dev:server"],
    },
  )

  assert.deepEqual(resolved, {
    service: "prism",
    port: 8800,
    securityMode: "verifiedSession",
    command: ["npm", "run", "dev:server"],
  })
})

test("reports missing required project metadata", () => {
  assert.throws(
    () => mergeProjectConfig({ service: "unknown" }, {}),
    /missing project metadata: port, securityMode, command/,
  )
})

test("rejects ports outside the TCP range", () => {
  assert.throws(
    () => mergeProjectConfig(
      {
        service: "example",
        port: 65536,
        securityMode: "public",
        command: ["npm", "start"],
      },
      {},
    ),
    /invalid project port/,
  )
})

test("normalizes host-app service names", () => {
  assert.equal(
    mergeProjectConfig(
      {
        service: "My-API",
        port: 3000,
        securityMode: "public",
        command: ["npm", "start"],
      },
      {},
    ).service,
    "my-api",
  )
})

test("allows register-only metadata without a process command", () => {
  assert.deepEqual(
    mergeProjectConfig(
      { service: "example", port: 3000, securityMode: "public" },
      {},
      { requireCommand: false },
    ),
    { service: "example", port: 3000, securityMode: "public" },
  )
})

test("renders read-only mounts for both configured Epiquery services", () => {
  const output = renderEpiqueryOverride("/tmp/epiquery templates")

  assert.match(output, /epi-general-internal-service:/)
  assert.match(output, /epi-general-service:/)
  assert.equal(output.match(/target: \/epiquery-templates/g)?.length, 2)
  assert.equal(output.match(/read_only: true/g)?.length, 2)
  assert.equal(output.match(/source: "\/tmp\/epiquery templates"/g)?.length, 2)
})

test("template checkout identity changes when branch or working files change", () => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "glg-templates-identity-"))
  const templatesDir = path.join(temporary, "epiquery-templates")
  fs.mkdirSync(templatesDir)
  const git = (...args) => spawnSync("git", ["-C", templatesDir, ...args], { encoding: "utf8" })
  assert.equal(spawnSync("git", ["init", "-q", templatesDir]).status, 0)
  git("config", "user.name", "Harness Test")
  git("config", "user.email", "harness@example.invalid")
  git("remote", "add", "origin", "git@github.com:glg/epiquery-templates.git")
  fs.writeFileSync(path.join(templatesDir, "getValue.sql"), "SELECT 1\n")
  assert.equal(git("add", "getValue.sql").status, 0)
  assert.equal(git("commit", "-m", "initial").status, 0)

  const clean = inspectTemplatesCheckout(templatesDir)
  fs.writeFileSync(path.join(templatesDir, "getValue.sql"), "SELECT 2\n")
  const modified = inspectTemplatesCheckout(templatesDir)
  assert.equal(clean.dirty, false)
  assert.equal(modified.dirty, true)
  assert.deepEqual(modified.dirtyFiles, ["getValue.sql"])
  assert.notEqual(modified.fingerprint, clean.fingerprint)

  fs.rmSync(temporary, { recursive: true, force: true })
})

test("detects executable SQL mutations but ignores comments", () => {
  assert.equal(containsSqlMutation("SELECT TOP 10 * FROM dbo.Person"), false)
  assert.equal(
    containsSqlMutation("-- UPDATE is discussed here\nSELECT 1 AS value"),
    false,
  )
  assert.equal(
    containsSqlMutation("/* DELETE example */\nUPDATE dbo.Person SET Name = @name"),
    true,
  )
  assert.equal(containsSqlMutation("SELECT * INTO #ids FROM dbo.Person"), true)
  assert.equal(
    containsSqlMutation("SELECT '--' AS marker; DELETE FROM dbo.Person"),
    true,
  )
  assert.equal(containsSqlMutation("SELECT 'DELETE' AS operation"), false)
})

test("legacy Mustache templates fail closed without write authorization", () => {
  assert.equal(requiresWriteAuthorization("getValue.mustache", "SELECT 1"), true)
  assert.equal(requiresWriteAuthorization("getValue.sql", "SELECT 1"), false)
  assert.equal(requiresWriteAuthorization("updateValue.sql", "UPDATE dbo.Value SET X = 1"), true)
  assert.equal(
    requiresWriteAuthorization("denyValue.sql", "DENY SELECT ON dbo.Value TO public"),
    true,
  )
  assert.equal(
    requiresWriteAuthorization("checkValue.sql", "DBCC CHECKIDENT ('dbo.Value')"),
    true,
  )
  assert.equal(
    requiresWriteAuthorization("declareValue.sql", "DECLARE @id int; SELECT @id"),
    true,
  )
})

test("finds Epiquery errors embedded in successful HTTP responses", () => {
  assert.deepEqual(findEpiqueryErrors([{ id: 1 }]), [])
  assert.deepEqual(
    findEpiqueryErrors([
      {
        message: "error",
        error: "Invalid object name",
        errorDetail: { code: "EREQUEST" },
      },
    ]),
    [
      {
        message: "Invalid object name",
        code: "EREQUEST",
      },
    ],
  )
  assert.deepEqual(
    findEpiqueryErrors({ error: "unable to find connection by name 'bad'" }),
    [{ message: "unable to find connection by name 'bad'", code: null }],
  )
})

test("separates curl response bodies from HTTP status", () => {
  assert.deepEqual(parseCurlResponse('[{"id":1}]\n200'), {
    status: 200,
    contentType: null,
    body: '[{"id":1}]',
  })
  assert.deepEqual(parseCurlResponse('\n200\napplication/json; charset=utf-8'), {
    status: 200,
    contentType: "application/json; charset=utf-8",
    body: "",
  })
  assert.throws(() => parseCurlResponse("missing status"), /HTTP status/)
})

test("preserves an authentication redirect instead of a followed login-page status", () => {
  const redirectUrl = "https://session.dev.glgresearch.com/bounce/bounceme?url=fixture"
  assert.deepEqual(parseCurlResponse(`Redirecting\n307\ntext/plain\nredirect:${redirectUrl}`), {
    body: "Redirecting",
    status: 307,
    contentType: "text/plain",
    redirectUrl,
  })
})

test("treats Epiquery's empty JSON response as a successful zero-row result", () => {
  assert.deepEqual(
    parseEpiqueryBody({
      body: "",
      contentType: "application/json; charset=utf-8",
      status: 200,
    }),
    [],
  )
  assert.throws(
    () => parseEpiqueryBody({ body: "", contentType: "text/html", status: 200 }),
    /did not return JSON/,
  )
})

test("plans host-app registration with separate secrets and Compose roots", () => {
  const plan = buildProjectEnsurePlan({
    cacheFile: "/cache/glgroup.json",
    committedOverride: "/streamliner/docker-compose.override.yaml",
    committedOverrideExists: true,
    cacheIsDevelopment: false,
    composeExists: false,
    composeFile: "/streamliner/docker-compose.yaml",
    configRoot: "/gds",
    epiqueryOverride: "/cache/epiquery.override.yaml",
    project: {
      service: "consultations-api",
      port: 3020,
      securityMode: "verifiedSession",
      command: ["npm", "run", "dev"],
    },
  })

  assert.deepEqual(plan[0], {
    command: "glgroup",
    cwd: "/streamliner",
    args: [
      "localdev",
      "bootstrap",
      "-x",
      "--environment",
      "development",
      "-p",
      "/gds",
      "-d",
      "/streamliner/docker-compose.yaml",
      "--cachefile",
      "/cache/glgroup.json",
    ],
  })
  assert.deepEqual(plan[1], {
    command: "glgroup",
    cwd: "/streamliner",
    args: [
      "localdev",
      "host-app",
      "-d",
      "/streamliner/docker-compose.yaml",
      "-s",
      "consultations-api",
      "-p",
      "3020",
      "--securityMode",
      "verifiedSession",
      "--cachefile",
      "/cache/glgroup.json",
    ],
  })
  assert.deepEqual(plan[2].args.filter((value) => value === "-f").length, 1)
  assert.equal(
    plan[2].args[plan[2].args.indexOf("-f") + 1],
    "/streamliner/docker-compose.yaml /streamliner/docker-compose.override.yaml /cache/epiquery.override.yaml",
  )
  assert.deepEqual(plan[2].args.slice(-4), [
    "--environment",
    "development",
    "--cachefile",
    "/cache/glgroup.json",
  ])
  assert.equal(plan[2].args[plan[2].args.indexOf("-p") + 1], "/gds")
})

test("plans Epiquery startup with the generated mount override", () => {
  const plan = buildEpiqueryEnsurePlan({
    cacheFile: "/cache/glgroup.json",
    committedOverride: "/streamliner/docker-compose.override.yaml",
    committedOverrideExists: true,
    cacheIsDevelopment: true,
    composeExists: true,
    composeFile: "/streamliner/docker-compose.yaml",
    configRoot: "/gds",
    epiqueryOverride: "/cache/epiquery.override.yaml",
  })

  assert.equal(plan.length, 1)
  assert.deepEqual(plan[0].args, [
    "localdev",
    "up",
    "-d",
    "-p",
    "/gds",
    "-f",
    "/streamliner/docker-compose.yaml /streamliner/docker-compose.override.yaml /cache/epiquery.override.yaml",
    "--environment",
    "development",
    "--cachefile",
    "/cache/glgroup.json",
  ])
})

test("existing Compose state is re-bootstrapped when the cache is not development", () => {
  const plan = buildEpiqueryEnsurePlan({
    cacheFile: "/cache/glgroup.json",
    cacheIsDevelopment: false,
    committedOverride: "/streamliner/docker-compose.override.yaml",
    committedOverrideExists: true,
    composeExists: true,
    composeFile: "/streamliner/docker-compose.yaml",
    configRoot: "/gds",
    epiqueryOverride: "/cache/epiquery.override.yaml",
  })

  assert.equal(plan[0].args[1], "bootstrap")
})

test("builds an encoded Epiquery POST URL", () => {
  assert.equal(
    buildEpiqueryUrl(
      "https://local.dev.glgresearch.com/epi-general-internal/",
      "GLGLIVE",
      "consultations-api/get consultation.sql",
    ),
    "https://local.dev.glgresearch.com/epi-general-internal/epiquery1/GLGLIVE/consultations-api/get%20consultation.sql",
  )
})

test("route verification rejects missing routes", () => {
  assert.equal(isAcceptableRouteStatus(302), true)
  assert.equal(isAcceptableRouteStatus(401), true)
  assert.equal(isAcceptableRouteStatus(403), true)
  assert.equal(isAcceptableRouteStatus(404), false)
  assert.equal(isAcceptableRouteStatus(500), false)
})

test("CLI dry-run returns a generic project plan without writing state", () => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "glg-localdev-test-"))
  const configRoot = path.join(temporary, "gds.clusterconfig.dev")
  const projectRoot = path.join(temporary, "example-api")
  const cacheRoot = path.join(temporary, "cache")
  fs.mkdirSync(configRoot)
  fs.mkdirSync(projectRoot)

  const result = spawnSync(
    process.execPath,
    [
      fileURLToPath(new URL("./localdev-harness.mjs", import.meta.url)),
      "project",
      "ensure",
      "--root",
      projectRoot,
      "--service",
      "example-api",
      "--port",
      "65431",
      "--security-mode",
      "public",
      "--command-json",
      '["npm","run","dev"]',
      "--config-root",
      configRoot,
      "--cache-root",
      cacheRoot,
      "--dry-run",
    ],
    { encoding: "utf8" },
  )

  assert.equal(result.status, 0, result.stderr)
  const output = JSON.parse(result.stdout)
  assert.equal(output.ok, true)
  assert.equal(output.project.service, "example-api")
  assert.equal(output.operations.at(-1).kind, "project-process")
  assert.equal(fs.existsSync(cacheRoot), false)
  fs.rmSync(temporary, { recursive: true, force: true })
})

test("CLI executes help and reports errors through a symlinked script path", (t) => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "glg-localdev-symlink-cli-"))
  t.after(() => fs.rmSync(temporary, { recursive: true, force: true }))
  const link = path.join(temporary, "harness.mjs")
  fs.symlinkSync(fileURLToPath(new URL("./localdev-harness.mjs", import.meta.url)), link)
  const help = spawnSync(process.execPath, [link, "--help"], { encoding: "utf8" })
  assert.equal(help.status, 0, help.stderr)
  assert.match(help.stdout, /Usage:/)
  const invalid = spawnSync(process.execPath, [link, "not-a-command"], { encoding: "utf8" })
  assert.equal(invalid.status, 2)
  assert.match(invalid.stderr, /INVALID_COMMAND/)
})

test("module import from stdin with a non-file argv path does not invoke the CLI", () => {
  const script = fileURLToPath(new URL("./localdev-harness.mjs", import.meta.url))
  const result = spawnSync(process.execPath, ["-", script], {
    encoding: "utf8",
    input: `await import(${JSON.stringify(new URL(`file://${script}`).href)})\n`,
  })
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stdout, "")
})

test("Epiquery query dry-run plans an unpersisted worktree", () => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "glg-epiquery-test-"))
  const configRoot = path.join(temporary, "gds.clusterconfig.dev")
  const composeRoot = path.join(temporary, "streamliner")
  const templatesDir = path.join(temporary, "epiquery-templates.issue-1")
  const cacheRoot = path.join(temporary, "cache")
  fs.mkdirSync(configRoot)
  fs.mkdirSync(composeRoot)
  fs.mkdirSync(templatesDir)
  fs.writeFileSync(path.join(composeRoot, "docker-compose.yaml"), "services: {}\n")
  fs.writeFileSync(path.join(composeRoot, "docker-compose.override.yaml"), "services: {}\n")
  fs.writeFileSync(path.join(templatesDir, "getValue.sql"), "SELECT 1 AS value\n")
  spawnSync("git", ["init", "-q", templatesDir])
  spawnSync("git", ["-C", templatesDir, "remote", "add", "origin", "git@github.com:glg/epiquery-templates.git"])

  const result = spawnSync(
    process.execPath,
    [
      fileURLToPath(new URL("./localdev-harness.mjs", import.meta.url)),
      "epiquery",
      "query",
      "--templates-dir",
      templatesDir,
      "--connection",
      "GLGLIVE",
      "--template",
      "getValue.sql",
      "--config-root",
      configRoot,
      "--compose-root",
      composeRoot,
      "--cache-root",
      cacheRoot,
      "--dry-run",
    ],
    { encoding: "utf8" },
  )

  assert.equal(result.status, 0, result.stderr)
  const output = JSON.parse(result.stdout)
  assert.equal(output.ok, true)
  assert.equal(output.template, "getValue.sql")
  const upOperation = output.ensure.operations.at(-1)
  assert.equal(upOperation.cwd, composeRoot)
  assert.equal(upOperation.args[upOperation.args.indexOf("-p") + 1], configRoot)
  assert.match(
    upOperation.args[upOperation.args.indexOf("-f") + 1],
    new RegExp(`${composeRoot}/docker-compose\\.yaml`),
  )
  assert.equal(fs.existsSync(cacheRoot), false)
  fs.rmSync(temporary, { recursive: true, force: true })
})

test("query rejects a templates checkout changed since it was ensured", () => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "glg-epiquery-drift-"))
  const templatesDir = path.join(temporary, "epiquery-templates")
  const cacheRoot = path.join(temporary, "cache")
  const configRoot = path.join(temporary, "gds.clusterconfig.dev")
  fs.mkdirSync(templatesDir)
  fs.mkdirSync(cacheRoot)
  fs.mkdirSync(configRoot)
  const git = (...args) => spawnSync("git", ["-C", templatesDir, ...args], { encoding: "utf8" })
  spawnSync("git", ["init", "-q", templatesDir])
  git("remote", "add", "origin", "git@github.com:glg/epiquery-templates.git")
  fs.writeFileSync(path.join(templatesDir, "getValue.sql"), "SELECT 1\n")
  const checkout = inspectTemplatesCheckout(templatesDir)
  fs.writeFileSync(path.join(templatesDir, "getValue.sql"), "SELECT 2\n")
  fs.writeFileSync(path.join(cacheRoot, "epiquery.json"), `${JSON.stringify({
    baseUrl: "https://local.dev.glgresearch.com/epi-general-internal",
    checkout,
    status: "ready",
    templatesDir,
  })}\n`)

  const result = spawnSync(
    process.execPath,
    [
      fileURLToPath(new URL("./localdev-harness.mjs", import.meta.url)),
      "epiquery", "query", "--connection", "GLGLIVE", "--template", "getValue.sql",
      "--config-root", configRoot, "--cache-root", cacheRoot,
    ],
    { encoding: "utf8" },
  )
  assert.equal(result.status, 3)
  assert.equal(JSON.parse(result.stderr).error.code, "EPIQUERY_CHECKOUT_CHANGED")

  const binDir = path.join(temporary, "bin")
  fs.mkdirSync(binDir)
  const currentCheckout = inspectTemplatesCheckout(templatesDir)
  fs.writeFileSync(path.join(cacheRoot, "epiquery.json"), `${JSON.stringify({
    baseUrl: "https://local.dev.glgresearch.com/epi-general-internal",
    checkout: currentCheckout,
    status: "ready",
    templatesDir,
  })}\n`)
  fs.writeFileSync(path.join(binDir, "docker"), `#!/usr/bin/env node
const args = process.argv.slice(2)
if (args[0] === "exec" && args[2] === "node") {
  process.stdout.write('[{"name":"fixture","driver":"fixture"}]')
  process.exit(0)
}
if (args[0] === "inspect") {
  process.stdout.write(args.some((arg) => arg.includes("Mounts"))
    ? JSON.stringify([{ Source: "/main/epiquery-templates", Destination: "/epiquery-templates" }])
    : "true")
}
`, { mode: 0o755 })
  const mountMismatch = spawnSync(
    process.execPath,
    [
      fileURLToPath(new URL("./localdev-harness.mjs", import.meta.url)),
      "epiquery", "query", "--connection", "GLGLIVE", "--template", "getValue.sql",
      "--config-root", configRoot, "--cache-root", cacheRoot,
    ],
    { encoding: "utf8", env: { ...process.env, PATH: `${binDir}:${process.env.PATH}` } },
  )
  assert.equal(mountMismatch.status, 3, mountMismatch.stderr)
  assert.equal(JSON.parse(mountMismatch.stderr).error.code, "EPIQUERY_MOUNT_VERIFY_FAILED")
  fs.rmSync(temporary, { recursive: true, force: true })
})

for (const scenario of [
  { name: "matching public route", publicStatus: 200 },
  { name: "public sign-in required", publicStatus: 307 },
  { name: "expired explicit public credentials", publicStatus: 307, credentials: true },
  { name: "detached CLI remains alive after mounting", publicStatus: 200, linger: true },
  { name: "startup fails before requested mounts", publicStatus: 200, startupFailure: true },
  { name: "warm switch preserves running configuration without SSO", publicStatus: 200, warm: true },
  { name: "internal ACL enforcement is enabled", publicStatus: 200, aclEnabled: true },
  { name: "internal proxy is not public", publicStatus: 200, protectedInternal: true },
]) test(`ensure finalizes an already-mounted checkout: ${scenario.name}`, () => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "glg-epiquery-finalize-"))
  const configRoot = path.join(temporary, "gds.clusterconfig.dev")
  const composeRoot = path.join(temporary, "streamliner")
  const cacheRoot = path.join(temporary, "cache")
  const templatesDir = path.join(temporary, "templates")
  const binDir = path.join(temporary, "bin")
  for (const directory of [configRoot, composeRoot, cacheRoot, templatesDir, binDir]) {
    fs.mkdirSync(directory)
  }
  fs.writeFileSync(path.join(composeRoot, "docker-compose.yaml"), "services: {}\n")
  fs.writeFileSync(path.join(cacheRoot, "glgroup.json"), '{"environment":"development"}\n')
  spawnSync("git", ["init", "-q", templatesDir])
  spawnSync("git", ["-C", templatesDir, "remote", "add", "origin", "git@github.com:glg/epiquery-templates.git"])
  const services = ["epi-general-internal-service", "epi-general-service"]
  const previousContainers = Object.fromEntries(services.map((service) => [service, {
    exists: true,
    mountSource: templatesDir,
    running: true,
  }]))
  fs.writeFileSync(path.join(cacheRoot, "epiquery.json"), `${JSON.stringify({
    baseUrl: "https://local.dev.glgresearch.com/epi-general-internal",
    previousContainers,
    status: "pending",
    templatesDir,
  })}\n`)

  fs.writeFileSync(path.join(binDir, "docker"), `#!/usr/bin/env node
const fs = require("node:fs")
const args = process.argv.slice(2)
if (args[0] === "exec" && args[2] === "node") {
  const retryMarker = ${JSON.stringify(path.join(temporary, "connections-retry-"))} + args[1]
  if (${Boolean(scenario.warm)} && !fs.existsSync(retryMarker)) {
    fs.writeFileSync(retryMarker, "warming")
    process.exit(1)
  }
  process.stdout.write('[{"name":"fixture","driver":"fixture"}]')
  process.exit(0)
}
if (args[0] === "inspect") {
  if (args.some(arg => arg.includes("SECURITY_MODE"))) {
    process.stdout.write(${Boolean(scenario.protectedInternal)} && args.at(-1).endsWith("nginx") ? "" : "public")
    process.exit(0)
  }
  if (args.some(arg => arg.includes("Config.Env"))) {
    process.stdout.write(JSON.stringify({environment:["SECRET=discard-me$value"],image:"sha256:fixture"}))
    process.exit(0)
  }
  const switched = fs.existsSync(${JSON.stringify(path.join(temporary, "glgroup-called"))}) ||
    fs.existsSync(${JSON.stringify(path.join(temporary, "docker-compose-called"))})
  const mountSource = ${Boolean(scenario.linger || scenario.startupFailure || scenario.warm)} && !switched
    ? ${JSON.stringify(path.join(temporary, "old-templates"))}
    : ${JSON.stringify(templatesDir)}
  process.stdout.write(args.some((arg) => arg.includes("Mounts"))
    ? JSON.stringify([{ Source: mountSource, Destination: "/epiquery-templates" }])
    : String(!${Boolean(scenario.linger || scenario.startupFailure)} || switched))
}
if (args[0] === "compose") {
  const payload = JSON.parse(fs.readFileSync(0, "utf8"))
  if (!args.includes("--no-deps") || !args.includes("never")) process.exit(9)
  for (const service of Object.values(payload.services)) {
    if (service.image !== "sha256:fixture" || service.environment.SECRET !== "discard-me$$value") process.exit(9)
  }
  fs.writeFileSync(${JSON.stringify(path.join(temporary, "docker-compose-called"))}, "called")
}
`, { mode: 0o755 })
  fs.writeFileSync(path.join(binDir, "curl"), `#!/usr/bin/env node
const args = process.argv.slice(2)
if (args[0] !== "-q") process.exit(42)
const url = args.at(-1)
if (url.includes("/connections")) {
  if (url.includes("/epi-general/") && ${scenario.publicStatus} === 307) {
    process.stdout.write("Redirecting\\n307\\ntext/plain\\nredirect:https://session.dev.glgresearch.com/bounce/bounceme?url=fixture")
  } else {
    process.stdout.write('{"message":"ok","connections":[{"name":"fixture","driver":"fixture","password":"discard-me"}]}\\n200\\napplication/json\\nredirect:')
  }
} else process.stdout.write(JSON.stringify({message:"ok",aclsEnabled:${scenario.aclEnabled ? '"ENABLED"' : '"DISABLED"'}}))
`, { mode: 0o755 })
  const headerFile = path.join(temporary, "headers")
  if (scenario.credentials) fs.writeFileSync(headerFile, "Cookie: fixture-session\n", { mode: 0o600 })
  fs.writeFileSync(
    path.join(binDir, "glgroup"),
    scenario.linger ? `#!/usr/bin/env node
const fs = require("node:fs")
fs.writeFileSync(${JSON.stringify(path.join(temporary, "glgroup-called"))}, "called")
fs.writeFileSync(${JSON.stringify(path.join(temporary, "glgroup-pid"))}, String(process.pid))
setInterval(() => {}, 1000)
setTimeout(() => process.exit(7), 3000)
` : scenario.startupFailure ? "#!/bin/sh\nexit 7\n" : `#!/bin/sh\nprintf called > ${JSON.stringify(path.join(temporary, "glgroup-called"))}\nexit 1\n`,
    { mode: 0o755 },
  )

  const result = spawnSync(
    process.execPath,
    [
      fileURLToPath(new URL("./localdev-harness.mjs", import.meta.url)),
      "epiquery", "ensure", "--templates-dir", templatesDir,
      "--compose-root", composeRoot, "--config-root", configRoot,
      "--cache-root", cacheRoot,
      "--timeout", "0.1",
    ],
    {
      encoding: "utf8",
      env: { ...process.env, PATH: `${binDir}:${process.env.PATH}`,
        GLG_LOCALDEV_READINESS_HEADERS_FILE: scenario.credentials ? headerFile : "" },
    },
  )

  if (scenario.credentials) {
    assert.equal(result.status, 1, result.stderr)
    assert.equal(JSON.parse(result.stderr).error.code, "EPIQUERY_AUTH_REQUIRED")
  } else if (scenario.startupFailure) {
    assert.equal(result.status, 1, result.stderr)
    assert.equal(JSON.parse(result.stderr).error.code, "COMMAND_FAILED")
    assert.equal(JSON.parse(fs.readFileSync(path.join(cacheRoot, "epiquery.json"), "utf8")).status, "pending")
  } else if (scenario.aclEnabled || scenario.protectedInternal) {
    assert.equal(result.status, 3, result.stderr)
    assert.equal(JSON.parse(result.stderr).error.code, "EPIQUERY_VALIDATION_AUTH_ENABLED")
  } else {
    assert.equal(result.status, 0, result.stderr)
    const output = JSON.parse(result.stdout)
    assert.equal(output.epiquery.status, "ready")
    assert.equal(output.epiquery.composeRoot, composeRoot)
    assert.equal(output.epiquery.routeChecks["epi-general-internal"].status, "verified")
    assert.equal(output.epiquery.routeChecks["epi-general"].status,
      scenario.publicStatus === 307 ? "authentication-required" : "verified")
    assert.equal(result.stdout.includes("discard-me"), false)
  }
  assert.equal(fs.existsSync(path.join(temporary, "glgroup-called")), Boolean(scenario.linger))
  assert.equal(fs.existsSync(path.join(temporary, "docker-compose-called")), Boolean(scenario.warm))
  if (scenario.linger) {
    const pid = Number(fs.readFileSync(path.join(temporary, "glgroup-pid"), "utf8"))
    assert.throws(() => process.kill(pid, 0), { code: "ESRCH" })
  }
  fs.rmSync(temporary, { recursive: true, force: true })
})

test("automated queries reject a cached authenticated epi-general target", () => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "glg-epiquery-instance-"))
  const configRoot = path.join(temporary, "config")
  const cacheRoot = path.join(temporary, "cache")
  const templatesDir = path.join(temporary, "templates")
  for (const directory of [configRoot, cacheRoot, templatesDir]) fs.mkdirSync(directory)
  spawnSync("git", ["init", "-q", templatesDir])
  spawnSync("git", ["-C", templatesDir, "remote", "add", "origin", "git@github.com:glg/epiquery-templates.git"])
  fs.writeFileSync(path.join(templatesDir, "getValue.sql"), "SELECT 1\n")
  fs.writeFileSync(path.join(cacheRoot, "epiquery.json"), JSON.stringify({
    status: "ready", templatesDir, baseUrl: "https://local.dev.glgresearch.com/epi-general",
  }))
  const result = spawnSync(process.execPath, [
    fileURLToPath(new URL("./localdev-harness.mjs", import.meta.url)),
    "epiquery", "query", "--connection", "glglive", "--template", "getValue.sql", "--dry-run",
    "--config-root", configRoot, "--cache-root", cacheRoot,
  ], { encoding: "utf8" })
  assert.equal(result.status, 3, result.stderr)
  assert.equal(JSON.parse(result.stderr).error.code, "EPIQUERY_VALIDATION_INSTANCE_MISMATCH")
  fs.rmSync(temporary, { recursive: true, force: true })
})

test("failed Epiquery replacement restores the previous mount and state", async () => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "glg-epiquery-replace-"))
  const configRoot = path.join(temporary, "gds.clusterconfig.dev")
  const cacheRoot = path.join(temporary, "cache")
  const binDir = path.join(temporary, "bin")
  const previousTemplates = path.join(temporary, "templates-previous")
  const interruptedTemplates = path.join(temporary, "templates-interrupted")
  const requestedTemplates = path.join(temporary, "templates-requested")
  fs.mkdirSync(configRoot)
  fs.mkdirSync(cacheRoot)
  fs.mkdirSync(binDir)
  fs.writeFileSync(path.join(configRoot, "docker-compose.yaml"), "services: {}\n")
  fs.writeFileSync(path.join(cacheRoot, "glgroup.json"), '{"environment":"development"}\n')

  for (const templatesDir of [previousTemplates, interruptedTemplates, requestedTemplates]) {
    fs.mkdirSync(templatesDir)
    spawnSync("git", ["init", "-q", templatesDir])
    spawnSync("git", ["-C", templatesDir, "remote", "add", "origin", "git@github.com:glg/epiquery-templates.git"])
  }
  const overrideFile = path.join(cacheRoot, "epiquery.override.yaml")
  const stateFile = path.join(cacheRoot, "epiquery.json")
  const mountedOverrideFile = path.join(cacheRoot, "mounted-before-interruption.yaml")
  fs.writeFileSync(overrideFile, renderEpiqueryOverride(interruptedTemplates))
  fs.writeFileSync(mountedOverrideFile, renderEpiqueryOverride(previousTemplates))
  fs.writeFileSync(stateFile, `${JSON.stringify({
    baseUrl: "https://local.dev.glgresearch.com/epi-general-internal",
    overrideFile,
    previousContainers: Object.fromEntries([
      "epi-general-internal-service",
      "epi-general-service",
    ].map((service) => [service, {
      exists: true,
      mountSource: previousTemplates,
      running: true,
    }])),
    status: "pending",
    templatesDir: interruptedTemplates,
  })}\n`)

  const fakeDocker = path.join(binDir, "docker")
  const activeOverrideFile = path.join(cacheRoot, "active-override")
  fs.writeFileSync(activeOverrideFile, mountedOverrideFile)
  fs.writeFileSync(fakeDocker, `#!/usr/bin/env node
const fs = require("node:fs")
const args = process.argv.slice(2)
if (args[0] === "exec" && args[2] === "node") {
  process.stdout.write('[{"name":"fixture","driver":"fixture"}]')
  process.exit(0)
}
if (args[0] === "inspect") {
  if (args.some(arg => arg.includes("Config.Env"))) {
    process.stdout.write(JSON.stringify({environment:["SECRET=discard-me$value"],image:"sha256:fixture"}))
    process.exit(0)
  }
  const activeOverride = fs.existsSync(${JSON.stringify(activeOverrideFile)})
    ? fs.readFileSync(${JSON.stringify(activeOverrideFile)}, "utf8")
    : ${JSON.stringify(overrideFile)}
  const yaml = fs.readFileSync(activeOverride, "utf8")
  const source = yaml.match(/source: (".*")/)?.[1]
  const mount = source ? JSON.parse(source) : ${JSON.stringify(previousTemplates)}
  if (args.some((arg) => arg.includes("Mounts"))) {
    process.stdout.write(JSON.stringify([{ Source: mount, Destination: "/epiquery-templates" }]))
  } else {
    process.stdout.write("true")
  }
}
if (args[0] === "compose") {
  const files = args.filter((arg, index) => args[index - 1] === "-f" && arg !== "-")
  fs.writeFileSync(${JSON.stringify(activeOverrideFile)}, files.at(-1))
  const payload = JSON.parse(fs.readFileSync(0, "utf8"))
  if (Object.values(payload.services).some(service => service.environment.SECRET !== "discard-me$$value")) process.exit(9)
}
`, { mode: 0o755 })
  const fakeGlgroup = path.join(binDir, "glgroup")
  fs.writeFileSync(fakeGlgroup, `#!/usr/bin/env node
const fs = require("node:fs")
const args = process.argv.slice(2)
const fileIndex = args.indexOf("-f")
if (fileIndex >= 0) {
  const files = args[fileIndex + 1].split(" ")
  fs.writeFileSync(${JSON.stringify(activeOverrideFile)}, files.at(-1))
}
`, { mode: 0o755 })
  const fakeCurl = path.join(binDir, "curl")
  fs.writeFileSync(fakeCurl, "#!/bin/sh\ncase \"$*\" in *connections*) printf '%s\\n' '{\"message\":\"ok\",\"connections\":[{\"name\":\"fixture\",\"driver\":\"fixture\",\"server\":\"discard-me\",\"config\":{\"password\":\"discard-me\"}}]}' '200' 'application/json' 'redirect:' ;; *) exit 1 ;; esac\n", { mode: 0o755 })

  const result = spawnSync(
    process.execPath,
    [
      fileURLToPath(new URL("./localdev-harness.mjs", import.meta.url)),
      "epiquery", "ensure", "--templates-dir", requestedTemplates, "--replace",
      "--config-root", configRoot, "--cache-root", cacheRoot, "--timeout", "0.01",
    ],
    {
      encoding: "utf8",
      env: { ...process.env, PATH: `${binDir}:${process.env.PATH}` },
    },
  )

  assert.equal(result.status, 1, result.stderr)
  assert.equal(JSON.parse(result.stderr).error.code, "EPIQUERY_DIAGNOSTIC_TIMEOUT")
  const state = JSON.parse(fs.readFileSync(stateFile, "utf8"))
  assert.equal(state.status, "ready")
  assert.equal(state.templatesDir, fs.realpathSync(previousTemplates))
  assert.match(fs.readFileSync(state.overrideFile, "utf8"), new RegExp(fs.realpathSync(previousTemplates)))
  const requestedOverride = path.join(
    cacheRoot,
    `epiquery-${createHash("sha256").update(fs.realpathSync(requestedTemplates)).digest("hex").slice(0, 16)}.override.yaml`,
  )
  assert.equal(fs.existsSync(requestedOverride), false)
  fs.rmSync(temporary, { recursive: true, force: true })
})

test("failed project setup leaves a pending cleanup journal", () => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "glg-localdev-failure-"))
  const configRoot = path.join(temporary, "gds.clusterconfig.dev")
  const projectRoot = path.join(temporary, "example-api")
  const cacheRoot = path.join(temporary, "cache")
  const binDir = path.join(temporary, "bin")
  fs.mkdirSync(configRoot)
  fs.mkdirSync(projectRoot)
  spawnSync("git", ["init", "-q", projectRoot])
  spawnSync("git", ["-C", projectRoot, "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "--allow-empty", "-qm", "fixture"])
  fs.mkdirSync(binDir)
  fs.writeFileSync(path.join(configRoot, "docker-compose.yaml"), "services: {}\n")
  fs.mkdirSync(cacheRoot)
  fs.writeFileSync(
    path.join(cacheRoot, "glgroup.json"),
    '{"environment":"development"}\n',
  )
  const fakeGlgroup = path.join(binDir, "glgroup")
  fs.writeFileSync(fakeGlgroup, "#!/bin/sh\nexit 1\n", { mode: 0o755 })

  const result = spawnSync(
    process.execPath,
    [
      fileURLToPath(new URL("./localdev-harness.mjs", import.meta.url)),
      "project",
      "ensure",
      "--root",
      projectRoot,
      "--service",
      "example-api",
      "--port",
      "65431",
      "--security-mode",
      "public",
      "--command-json",
      '["npm","run","dev"]',
      "--config-root",
      configRoot,
      "--cache-root",
      cacheRoot,
    ],
    {
      encoding: "utf8",
      env: { ...process.env, PATH: `${binDir}:${process.env.PATH}` },
    },
  )

  assert.equal(result.status, 1)
  const stateFiles = fs.readdirSync(path.join(cacheRoot, "projects"))
  assert.equal(stateFiles.length, 1)
  const state = JSON.parse(
    fs.readFileSync(path.join(cacheRoot, "projects", stateFiles[0]), "utf8"),
  )
  assert.equal(state.status, "pending")
  assert.equal(state.service, "example-api")
  fs.rmSync(temporary, { recursive: true, force: true })
})

test("queries reject pending Epiquery state", () => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "glg-epiquery-pending-"))
  const templatesDir = path.join(temporary, "epiquery-templates")
  const cacheRoot = path.join(temporary, "cache")
  fs.mkdirSync(templatesDir)
  fs.mkdirSync(cacheRoot)
  fs.writeFileSync(path.join(templatesDir, "getValue.sql"), "SELECT 1 AS value\n")
  fs.writeFileSync(
    path.join(cacheRoot, "epiquery.json"),
    `${JSON.stringify({
      baseUrl: "https://local.dev.glgresearch.com/epi-general-internal",
      status: "pending",
      templatesDir,
    })}\n`,
  )

  const result = spawnSync(
    process.execPath,
    [
      fileURLToPath(new URL("./localdev-harness.mjs", import.meta.url)),
      "epiquery",
      "query",
      "--connection",
      "GLGLIVE",
      "--template",
      "getValue.sql",
      "--cache-root",
      cacheRoot,
      "--dry-run",
    ],
    { encoding: "utf8" },
  )

  assert.equal(result.status, 3)
  assert.equal(JSON.parse(result.stderr).error.code, "EPIQUERY_NOT_READY")
  fs.rmSync(temporary, { recursive: true, force: true })
})

test("cleanup preserves project state when Compose cannot be inspected", () => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "glg-localdev-cleanup-"))
  const configRoot = path.join(temporary, "gds.clusterconfig.dev")
  const projectRoot = path.join(temporary, "example-api")
  const cacheRoot = path.join(temporary, "cache")
  const stateDir = path.join(cacheRoot, "projects")
  const binDir = path.join(temporary, "bin")
  fs.mkdirSync(configRoot)
  fs.mkdirSync(projectRoot)
  fs.mkdirSync(stateDir, { recursive: true })
  fs.mkdirSync(binDir)
  fs.writeFileSync(path.join(configRoot, "docker-compose.yaml"), "invalid: [\n")
  const key = createHash("sha256")
    .update(fs.realpathSync(projectRoot))
    .digest("hex")
    .slice(0, 16)
  const stateFile = path.join(stateDir, `${key}.json`)
  fs.writeFileSync(stateFile, `${JSON.stringify({
    hostAppService: "example-api-hostapp",
    owned: false,
    pid: null,
    port: 65431,
    root: projectRoot,
    service: "example-api",
    status: "pending",
  })}\n`)
  const fakeDocker = path.join(binDir, "docker")
  fs.writeFileSync(fakeDocker, "#!/bin/sh\nexit 1\n", { mode: 0o755 })

  const result = spawnSync(
    process.execPath,
    [
      fileURLToPath(new URL("./localdev-harness.mjs", import.meta.url)),
      "project",
      "stop",
      "--root",
      projectRoot,
      "--config-root",
      configRoot,
      "--cache-root",
      cacheRoot,
    ],
    {
      encoding: "utf8",
      env: { ...process.env, PATH: `${binDir}:${process.env.PATH}` },
    },
  )

  assert.equal(result.status, 1)
  assert.equal(JSON.parse(result.stderr).error.code, "CLEANUP_VERIFY_FAILED")
  assert.equal(fs.existsSync(stateFile), true)
  fs.rmSync(temporary, { recursive: true, force: true })
})

test("a stale malformed lock is reclaimed", () => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "glg-localdev-lock-"))
  const projectRoot = path.join(temporary, "example-api")
  const cacheRoot = path.join(temporary, "cache")
  fs.mkdirSync(projectRoot)
  fs.mkdirSync(cacheRoot)
  const lockFile = path.join(cacheRoot, ".lock")
  fs.writeFileSync(lockFile, "{")
  const stale = new Date(Date.now() - 10_000)
  fs.utimesSync(lockFile, stale, stale)

  const result = spawnSync(
    process.execPath,
    [
      fileURLToPath(new URL("./localdev-harness.mjs", import.meta.url)),
      "project",
      "stop",
      "--root",
      projectRoot,
      "--cache-root",
      cacheRoot,
    ],
    { encoding: "utf8" },
  )

  assert.equal(result.status, 0, result.stderr)
  assert.equal(fs.existsSync(lockFile), false)
  fs.rmSync(temporary, { recursive: true, force: true })
})
