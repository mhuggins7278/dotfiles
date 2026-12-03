import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import test from "node:test"

test("agent-fix starts Rex before any repository setup", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agent-fix-launch-test-"))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const config = path.join(root, "config", "gh-dash")
  const scripts = path.join(root, "scripts")
  const repo = path.join(root, "repo with spaces")
  fs.mkdirSync(config, { recursive: true })
  fs.mkdirSync(scripts)
  fs.mkdirSync(repo)
  const agent = path.join(config, "agent-fix")
  fs.copyFileSync(fileURLToPath(new URL("./agent-fix", import.meta.url)), agent)
  fs.chmodSync(agent, 0o755)
  fs.writeFileSync(path.join(scripts, "rex-window"), `#!/usr/bin/env node
require("node:fs").writeFileSync(process.env.FIXTURE_LAUNCH, JSON.stringify(process.argv.slice(2)))
`, { mode: 0o755 })
  const result = spawnSync("bash", [agent, "123", "fixture/repo", repo], {
    encoding: "utf8", env: { ...process.env, TMPDIR: root,
      FIXTURE_LAUNCH: path.join(root, "launch.json") },
  })
  assert.equal(result.status, 0, result.stderr || result.stdout)
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root, "launch.json"), "utf8")), [
    "--session", "issue-123", "--tab", "repo--issue-123", "--cwd", repo,
    "--", fs.realpathSync(agent), "--in-rex", "123", "fixture/repo", repo,
  ])
})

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
  executable("opencode", `
require("node:fs").writeFileSync(process.env.FIXTURE_LAUNCH, JSON.stringify(process.argv.slice(2)))
`)

  const result = spawnSync("bash", [
    fileURLToPath(new URL("./agent-fix", import.meta.url)),
    "--in-rex", "123", "fixture/repo", repo,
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
  assert.equal(launchArgs.includes("--session-agent"), false)
})

const epiqueryFixtures = [
  { name: "uses the stable epiquery checkout for a new issue branch" },
  { name: "reuses an existing dirty epiquery issue worktree", existing: true },
  { name: "reuses an epiquery worktree even when the stable checkout is dirty", existing: true, dirty: true },
  { name: "accepts an epiquery issue worktree supplied as the repo path", existing: true, linked: true },
  { name: "resumes a dirty epiquery issue branch in the stable checkout", existing: true, atRepo: true, dirty: true },
  { name: "refuses to switch a dirty stable epiquery checkout", dirty: true, error: /checkout is dirty/ },
  { name: "requires the stable epiquery checkout for a new branch", linked: true, error: /stable checkout/ },
  { name: "fails closed when epiquery worktree discovery fails", discoveryFails: true, error: /fixture discovery failed/ },
  { name: "does not fall back from a missing epiquery issue worktree", existing: true, missing: true, error: /missing worktree path/ },
  { name: "rejects an epiquery worktree on the wrong branch", existing: true, wrongBranch: true, error: /failed to prepare epiquery-templates branch/ },
]

epiqueryFixtures.forEach((fixture) => test(`agent-fix ${fixture.name}`, (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agent-fix-epiquery-test-"))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const repo = path.join(root, "epiquery-templates")
  fs.mkdirSync(repo)
  if (fixture.linked) fs.writeFileSync(path.join(repo, ".git"), "gitdir: fixture")
  const worktree = fixture.atRepo || fixture.linked
    ? repo : path.join(root, "existing issue lane with spaces")
  if (fixture.existing && !fixture.missing && worktree !== repo) {
    fs.mkdirSync(worktree)
    fs.writeFileSync(path.join(worktree, ".git"), "gitdir: fixture")
  }
  const executable = (name, source) => fs.writeFileSync(
    path.join(root, name), `#!/usr/bin/env node\n${source}\n`, { mode: 0o755 },
  )
  const branchFile = path.join(root, "branch")
  const initialBranch = fixture.existing && worktree === repo
    ? "issue-123" : "issue-20903"
  fs.writeFileSync(branchFile, initialBranch)
  executable("git", `
const fs = require("node:fs")
const fixture = JSON.parse(process.env.FIXTURE_CONFIG)
let args = process.argv.slice(2)
const cwd = args[1]
fs.appendFileSync(process.env.FIXTURE_GIT_CALLS, JSON.stringify({ cwd, args: args.slice(2) }) + "\\n")
if (args[0] === "-C") args = args.slice(2)
if (args[0] === "rev-parse") console.log(process.env.FIXTURE_REPO)
else if (args[0] === "remote") console.log("origin")
else if (args[0] === "config") console.log("git@github.com:glg/epiquery-templates.git")
else if (args[0] === "fetch") {}
else if (args[0] === "status") {
  if (fixture.dirty || cwd !== process.env.FIXTURE_REPO) console.log(" M template.sql")
} else if (args[0] === "ls-remote") process.exit(2)
else if (args[0] === "show-ref") process.exit(fixture.existing ? 0 : 2)
else if (args[0] === "branch" && args[1] === "--show-current") {
  console.log(fixture.wrongBranch ? "other-branch" : cwd === process.env.FIXTURE_REPO
    ? fs.readFileSync(process.env.FIXTURE_BRANCH, "utf8") : "issue-123")
} else if (args[0] === "switch") {
  if (fixture.existing && process.env.FIXTURE_WORKTREE !== cwd) {
    console.error("fatal: 'issue-123' is already used by worktree at '" + process.env.FIXTURE_WORKTREE + "'")
    process.exit(128)
  }
  fs.writeFileSync(process.env.FIXTURE_BRANCH, args[1] === "--create" ? args[2] : args[1])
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
const fs = require("node:fs")
const fixture = JSON.parse(process.env.FIXTURE_CONFIG)
const args = process.argv.slice(2)
fs.appendFileSync(process.env.FIXTURE_WT_CALLS, JSON.stringify(args) + "\\n")
if (args[0] !== "-C" || args[2] !== "list") process.exit(1)
if (fixture.discoveryFails) {
  console.error("fixture discovery failed")
  process.exit(1)
}
console.log(JSON.stringify({items: fixture.existing ? [{
  branch: "issue-123", worktree: {path: process.env.FIXTURE_WORKTREE},
}] : []}))
`)
  executable("opencode", `
const fs = require("node:fs")
fs.writeFileSync(process.env.FIXTURE_LAUNCH, JSON.stringify({args: process.argv.slice(2), cwd: process.cwd()}))
`)

  const result = spawnSync("bash", [
    fileURLToPath(new URL("./agent-fix", import.meta.url)),
    "--in-rex", "123", "glg/epiquery-templates", repo,
  ], {
    cwd: root, encoding: "utf8", env: {
      ...process.env, PATH: `${root}:${process.env.PATH}`, TMPDIR: root,
      FIXTURE_REPO: repo, FIXTURE_BRANCH: branchFile,
      FIXTURE_LAUNCH: path.join(root, "launch.json"),
      FIXTURE_CONFIG: JSON.stringify(fixture), FIXTURE_WORKTREE: worktree,
      FIXTURE_GIT_CALLS: path.join(root, "git-calls.jsonl"),
      FIXTURE_WT_CALLS: path.join(root, "wt-calls.jsonl"),
    },
  })
  if (!fixture.error) assert.equal(result.status, 0, result.stderr || result.stdout)
  const gitCalls = fs.readFileSync(path.join(root, "git-calls.jsonl"), "utf8")
    .trim().split("\n").map((line) => JSON.parse(line))
  const switches = gitCalls.filter(({ args }) => args[0] === "switch")
  const wtCalls = fs.readFileSync(path.join(root, "wt-calls.jsonl"), "utf8")
    .trim().split("\n").map((line) => JSON.parse(line))
  assert.deepEqual(wtCalls, [["-C", repo, "list", "--format=json"]])
  if (fixture.error) {
    assert.notEqual(result.status, 0)
    assert.match(result.stderr + result.stdout, fixture.error)
    assert.equal(fs.existsSync(path.join(root, "launch.json")), false)
    assert.equal(switches.length, 0)
    assert.equal(fs.readFileSync(branchFile, "utf8"), initialBranch)
    return
  }
  assert.equal(switches.length, fixture.existing ? 0 : 1)
  assert.equal(
    fs.readFileSync(branchFile, "utf8"), fixture.existing ? initialBranch : "issue-123",
  )
  const launch = JSON.parse(fs.readFileSync(path.join(root, "launch.json"), "utf8"))
  const launchArgs = launch.args
  assert.equal(
    launch.cwd,
    fs.realpathSync(fixture.existing ? worktree : repo),
  )
  const prompt = launchArgs[launchArgs.indexOf("--prompt") + 1]
  assert.match(prompt, /load glg-localdev and verify the active template mount matches this prepared checkout/)
}))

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
    "--in-rex", "232", "glg/transaction-ledger", repo], {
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
  assert.ok(launch.args.includes("--in-current-terminal"))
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
    "--in-rex", "232", "glg/transaction-ledger", repo], {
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
