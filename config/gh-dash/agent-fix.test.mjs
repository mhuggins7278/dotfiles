import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import test from "node:test"

test("agent-fix validates the issue and launches its Worktrunk lane in Rex", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agent-fix-test-"))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const repo = path.join(root, "repo with spaces")
  const worktree = path.join(root, "existing lane")
  fs.mkdirSync(repo)
  fs.mkdirSync(worktree)
  const executable = (name, source) => fs.writeFileSync(
    path.join(root, name), `#!/usr/bin/env node\n${source}\n`, { mode: 0o755 },
  )
  executable("git", `
let args = process.argv.slice(2)
if (args[0] === "-C") args = args.slice(2)
if (args[0] === "rev-parse") console.log(process.env.FIXTURE_REPO)
else if (args[0] === "remote") console.log("origin")
else if (args[0] === "config") console.log("git@github.com:fixture/repo.git")
else if (args[0] === "fetch") {}
else if (args[0] === "ls-remote" || args[0] === "show-ref") process.exit(2)
else if (args[0] === "for-each-ref") {}
else if (args[0] === "branch") console.log("issue-123")
else process.exit(1)
`)
  executable("gh", `
const args = process.argv.slice(2)
if (args[0] === "issue") console.log("123")
else if (args[0] === "repo") console.log("main")
else if (args[0] === "api") console.log(JSON.stringify({data: {repository: {issue: {subIssues: {nodes: []}}}}}))
else process.exit(1)
`)
  executable("wt", `
const args = process.argv.slice(2)
if (args[0] === "-C") args.splice(0, 2)
if (args[0] === "list") console.log(JSON.stringify({items: [{
  branch: "issue-123", worktree: {path: process.env.FIXTURE_WORKTREE}
}]}))
else process.exit(1)
`)
  executable("rex", `
const args = process.argv.slice(2)
if (args[0] === "client" && args[1] === "ls") console.log(JSON.stringify({clients: [{client_id: "client:fixture", info: {kind: "app"}, connection_state: "connected", session_ids: []}]}))
else if (args[0] === "-C" && args[2] === "do") console.log("null")
else if (args[0] === "ls") console.log(JSON.stringify({sessions: []}))
else if (args[0] === "new") {
  require("node:fs").writeFileSync(process.env.FIXTURE_LAUNCH, JSON.stringify(args))
  console.log(JSON.stringify({session_id: "session:fixture"}))
} else if (args[0] === "session" && args[1] === "inspect") {
  console.log(JSON.stringify({windows: [{window_id: "window:fixture", label: "repo with spaces--issue-123", focused_block_id: "block:fixture"}]}))
} else process.exit(1)
`)

  const result = spawnSync("bash", [
    fileURLToPath(new URL("./agent-fix", import.meta.url)),
    "123", "fixture/repo", repo,
  ], {
    cwd: root, encoding: "utf8", env: {
      ...process.env, PATH: `${root}:${process.env.PATH}`, TMPDIR: root,
      FIXTURE_REPO: repo, FIXTURE_WORKTREE: worktree,
      FIXTURE_LAUNCH: path.join(root, "launch.json"),
    },
  })
  assert.equal(result.status, 0, result.stderr || result.stdout)
  const launchArgs = JSON.parse(fs.readFileSync(path.join(root, "launch.json"), "utf8"))
  const prompt = launchArgs[launchArgs.indexOf("--prompt") + 1]
  assert.equal(prompt.split("\n")[0], "/workon fixture/repo#123")
  assert.match(prompt, /Invoke the workon skill before implementing/)
  assert.match(prompt, /Work in this prepared lane/)
  assert.match(prompt, /staged, uncommitted human-review handoff/)
  assert.match(prompt, /Commit and PR publication are separate user requests/)
  assert.ok(launchArgs.includes("repo with spaces--issue-123"))
  assert.equal(launchArgs.includes("--session-agent"), false)
})

test("agent-fix uses the stable epiquery-templates checkout without Worktrunk", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agent-fix-epiquery-test-"))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const repo = path.join(root, "epiquery-templates")
  fs.mkdirSync(repo)
  const executable = (name, source) => fs.writeFileSync(
    path.join(root, name), `#!/usr/bin/env node\n${source}\n`, { mode: 0o755 },
  )
  const branchFile = path.join(root, "branch")
  fs.writeFileSync(branchFile, "issue-20903")
  executable("git", `
let args = process.argv.slice(2)
if (args[0] === "-C") args = args.slice(2)
if (args[0] === "rev-parse") console.log(process.env.FIXTURE_REPO)
else if (args[0] === "remote") console.log("origin")
else if (args[0] === "config") console.log("git@github.com:glg/epiquery-templates.git")
else if (args[0] === "fetch" || args[0] === "status") {}
else if (args[0] === "ls-remote" || args[0] === "show-ref") process.exit(2)
else if (args[0] === "branch" && args[1] === "--show-current") {
  console.log(require("node:fs").readFileSync(process.env.FIXTURE_BRANCH, "utf8"))
} else if (args[0] === "switch" && args[1] === "--create") {
  require("node:fs").writeFileSync(process.env.FIXTURE_BRANCH, args[2])
} else process.exit(1)
`)
  executable("gh", `
const args = process.argv.slice(2)
if (args[0] === "issue") console.log("123")
else if (args[0] === "repo") console.log("main")
else if (args[0] === "api") console.log(JSON.stringify({data: {repository: {issue: {subIssues: {nodes: []}}}}}))
else process.exit(1)
`)
  executable("wt", `
require("node:fs").writeFileSync(process.env.FIXTURE_WT_CALLED, "yes")
process.exit(1)
`)
  executable("rex", `
const fs = require("node:fs")
const args = process.argv.slice(2)
if (args[0] === "client" && args[1] === "ls") console.log(JSON.stringify({clients: []}))
else if (args[0] === "ls") console.log(JSON.stringify({sessions: []}))
else if (args[0] === "new") {
  fs.writeFileSync(process.env.FIXTURE_LAUNCH, JSON.stringify(args))
  console.log(JSON.stringify({session_id: "session:epi"}))
} else if (args[0] === "session" && args[1] === "inspect") {
  console.log(JSON.stringify({windows: [{window_id: "window:epi", label: "epiquery-templates--issue-123", focused_block_id: "block:epi"}]}))
} else process.exit(1)
`)

  const result = spawnSync("bash", [
    fileURLToPath(new URL("./agent-fix", import.meta.url)),
    "123", "glg/epiquery-templates", repo,
  ], {
    cwd: root, encoding: "utf8", env: {
      ...process.env, PATH: `${root}:${process.env.PATH}`, TMPDIR: root,
      FIXTURE_REPO: repo, FIXTURE_BRANCH: branchFile,
      FIXTURE_LAUNCH: path.join(root, "launch.json"),
      FIXTURE_WT_CALLED: path.join(root, "wt-called"),
    },
  })
  assert.equal(result.status, 0, result.stderr || result.stdout)
  assert.equal(fs.readFileSync(branchFile, "utf8"), "issue-123")
  assert.equal(fs.existsSync(path.join(root, "wt-called")), false)
  const launchArgs = JSON.parse(fs.readFileSync(path.join(root, "launch.json"), "utf8"))
  assert.equal(
    launchArgs[launchArgs.indexOf("--cwd") + 1], fs.realpathSync(repo),
  )
  assert.ok(launchArgs.includes("epiquery-templates--issue-123"))
})

test("agent-fix launches a coordinator that delegates parent implementation", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agent-fix-parent-test-"))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const repo = path.join(root, "transaction-ledger")
  const config = path.join(root, "config", "gh-dash")
  const scripts = path.join(root, "scripts")
  fs.mkdirSync(repo)
  fs.mkdirSync(config, { recursive: true })
  fs.mkdirSync(scripts)
  fs.copyFileSync(fileURLToPath(new URL("./agent-fix", import.meta.url)),
    path.join(config, "agent-fix"))
  fs.chmodSync(path.join(config, "agent-fix"), 0o755)

  const executable = (directory, name, source) => fs.writeFileSync(
    path.join(directory, name), `#!/usr/bin/env node\n${source}\n`, { mode: 0o755 },
  )
  executable(root, "git", `
let args = process.argv.slice(2)
if (args[0] === "-C") args = args.slice(2)
if (args[0] === "rev-parse") console.log(process.env.FIXTURE_REPO)
else if (args[0] === "remote") console.log("origin")
else if (args[0] === "config") console.log("git@github.com:glg/transaction-ledger.git")
else if (args[0] === "fetch") {}
else if (args[0] === "ls-remote" || args[0] === "show-ref") process.exit(2)
else process.exit(1)
`)
  executable(root, "gh", `
const args = process.argv.slice(2)
if (args[0] === "issue") console.log("232")
else if (args[0] === "repo") console.log("main")
else if (args[0] === "api") {
  if (process.env.FIXTURE_GRAPHQL_FAIL === "true") process.exit(1)
  console.log(JSON.stringify({data: {repository: {issue: {subIssues: {nodes: [{number: 1130}]}}}}}))
}
else process.exit(1)
`)
  executable(scripts, "rex-task", `
const fs = require("node:fs")
const args = process.argv.slice(2)
const promptFile = args[args.indexOf("--prompt-file") + 1]
fs.writeFileSync(process.env.FIXTURE_LAUNCH, JSON.stringify({args, prompt: fs.readFileSync(promptFile, "utf8")}))
`)

  const result = spawnSync("bash", [path.join(config, "agent-fix"),
    "232", "glg/transaction-ledger", repo], {
    cwd: root, encoding: "utf8", env: {
      ...process.env, PATH: `${root}:${scripts}:${process.env.PATH}`, TMPDIR: root,
      FIXTURE_REPO: repo, FIXTURE_LAUNCH: path.join(root, "launch.json"),
    },
  })

  assert.equal(result.status, 0, result.stderr || result.stdout)
  const launch = JSON.parse(fs.readFileSync(path.join(root, "launch.json"), "utf8"))
  assert.ok(launch.args.includes("--session-agent"))
  assert.equal(launch.args[launch.args.indexOf("--session-agent") + 1], "conductor")
  assert.equal(
    launch.args[launch.args.indexOf("--session-title") + 1],
    "agent-fix glg/transaction-ledger#232",
  )
  assert.ok(launch.args.includes("--allow-dirty-session"))
  assert.match(launch.prompt, /^\/workon glg\/transaction-ledger#232\nCoordinate the complete native child-issue tree/)
  assert.match(launch.prompt, /main session owns coordination, integration, verification, and handoff, not project-file implementation/)
  assert.match(launch.prompt, /Delegate code, tests, documentation, and implementation fixes to ticket-worker/)
  assert.match(launch.prompt, /stronger coding model/)
  assert.match(launch.prompt, /Group tightly coupled changes into one worker task/)
  assert.match(launch.prompt, /not one worker per issue or repository mechanically/)
  assert.match(launch.prompt, /track worker session IDs and verify returned diffs and evidence/)
  assert.match(launch.prompt, /Separate top-level sessions are optional/)
  assert.match(launch.prompt, /No commits, pushes, PRs/)

  fs.unlinkSync(path.join(root, "launch.json"))
  const failedDiscovery = spawnSync("bash", [path.join(config, "agent-fix"),
    "232", "glg/transaction-ledger", repo], {
    cwd: root, encoding: "utf8", env: {
      ...process.env, PATH: `${root}:${scripts}:${process.env.PATH}`, TMPDIR: root,
      FIXTURE_REPO: repo, FIXTURE_LAUNCH: path.join(root, "launch.json"),
      FIXTURE_GRAPHQL_FAIL: "true",
    },
  })
  assert.notEqual(failedDiscovery.status, 0)
  assert.equal(fs.existsSync(path.join(root, "launch.json")), false)
})

test("the conductor profile permits native workers and retains publication guards", () => {
  const conductor = fs.readFileSync(
    fileURLToPath(new URL("../opencode/agents/conductor.md", import.meta.url)), "utf8",
  )
  const frontmatter = conductor.split("---")[1]
  assert.match(frontmatter, /- action: subagent\n\s+resource: "\*"\n\s+effect: allow/)
  assert.match(frontmatter, /- action: subagent\n\s+resource: publisher\n\s+effect: deny/)
  assert.match(frontmatter, /- action: edit\n\s+resource: "\*"\n\s+effect: deny/)
  assert.match(conductor, /Do not implement or\nedit project files yourself/)
  assert.match(conductor, /delegate code, tests, documentation,\nand implementation fixes to `ticket-worker` by default/)
  assert.match(conductor, /assign it to a\nworker rather than taking it on here/)
  for (const command of ["git commit", "git push", "gh issue edit", "gh pr create", "gh pr merge"]) {
    assert.ok(frontmatter.includes(`- action: shell\n    resource: "${command}*"\n    effect: deny`))
  }

  const worker = fs.readFileSync(
    fileURLToPath(new URL("../opencode/agents/ticket-worker.md", import.meta.url)), "utf8",
  )
  assert.match(worker, /model: openai\/gpt-6\.1-sol#high/)
})
