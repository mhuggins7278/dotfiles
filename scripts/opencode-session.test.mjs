import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import test from "node:test"

const script = fileURLToPath(new URL("./opencode-session", import.meta.url))

function fixture(t, sessions = []) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "opencode-session-test-"))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const state = path.join(root, "state.json")
  fs.writeFileSync(state, JSON.stringify({ sessions, calls: [] }))
  const executable = (name, source) => fs.writeFileSync(
    path.join(root, name), `#!/usr/bin/env node\n${source}\n`, { mode: 0o755 },
  )
  executable("opencode", `
const fs = require("node:fs")
const stateFile = process.env.FIXTURE_STATE
const state = JSON.parse(fs.readFileSync(stateFile, "utf8"))
const args = process.argv.slice(2)
state.calls.push(args)
fs.writeFileSync(stateFile, JSON.stringify(state))
const method = args[1]
const route = args[2]
if (method === "get" && route.startsWith("/api/session?")) {
  const query = new URL("http://fixture" + route).searchParams
  const search = query.get("search") || ""
  const matches = state.sessions.filter((session) => session.title.includes(search))
  const secondPage = query.get("cursor") === "page-2"
  console.log(JSON.stringify({
    data: secondPage ? matches.slice(1) : matches.slice(0, 1),
    cursor: {next: !secondPage && matches.length > 1 ? "page-2" : null, previous: null},
  }))
} else if (method === "post" && route === "/api/session") {
  const body = JSON.parse(args[args.indexOf("--data") + 1])
  const session = {id: "ses_fixture", title: body.title, agent: body.agent, location: body.location}
  state.sessions.push(session)
  fs.writeFileSync(stateFile, JSON.stringify(state))
  console.log(JSON.stringify({data: session}))
} else if (method === "post" && route.endsWith("/prompt")) {
  const sessionID = route.split("/")[3]
  console.log(JSON.stringify({data: {id: "msg_fixture", sessionID, type: "user"}}))
} else if (method === "post" && route.includes("/wait")) {
  console.log(JSON.stringify({data: null}))
} else process.exit(1)
`)
  return { root, state, env: {
    ...process.env, PATH: `${root}:${process.env.PATH}`, FIXTURE_STATE: state,
  } }
}

function run(root, args, env) {
  return spawnSync("bash", [script, ...args], { cwd: root, encoding: "utf8", env })
}

test("creates a located OpenCode session, submits its prompt, and returns its ID", (t) => {
  const { root, state, env } = fixture(t)
  const prompt = path.join(root, "prompt.md")
  const directory = path.join(root, "worktree")
  fs.mkdirSync(directory)
  fs.writeFileSync(prompt, "Coordinate issue #232.")

  const result = run(root, [
    "start", "--title", "agent-fix glg/transaction-ledger#232",
    "--directory", directory, "--agent", "conductor",
    "--prompt-file", prompt,
  ], env)

  assert.equal(result.status, 0, result.stderr || result.stdout)
  assert.match(result.stdout, /ses_fixture/)
  const { sessions, calls } = JSON.parse(fs.readFileSync(state, "utf8"))
  assert.deepEqual(sessions[0], {
    id: "ses_fixture", title: "agent-fix glg/transaction-ledger#232",
    agent: "conductor", location: { directory: fs.realpathSync(directory) },
  })
  assert.equal(calls.filter((call) => call[1] === "post").length, 2)
  assert.equal(calls[2][2], "/api/session/ses_fixture/prompt")
  assert.equal(JSON.parse(calls[2][calls[2].indexOf("--data") + 1]).text,
    "Coordinate issue #232.")
})

test("reuses an exact matching session without resending its initial prompt", (t) => {
  const title = "agent-fix glg/price-bridge#1130"
  const directoryPath = fs.mkdtempSync(path.join(os.tmpdir(), "price-bridge.issue-1130-"))
  const directory = fs.realpathSync(directoryPath)
  t.after(() => fs.rmSync(directoryPath, { recursive: true, force: true }))
  const { root, state, env } = fixture(t, [{
    id: "ses_existing", title, agent: "build", location: { directory },
  }])
  const prompt = path.join(root, "prompt.md")
  fs.writeFileSync(prompt, "Do not create a duplicate worker.")

  const result = run(root, [
    "start", "--title", title, "--directory", directory,
    "--agent", "build", "--prompt-file", prompt,
  ], env)

  assert.equal(result.status, 0, result.stderr || result.stdout)
  assert.match(result.stdout, /ses_existing.*reused/)
  const { calls } = JSON.parse(fs.readFileSync(state, "utf8"))
  assert.equal(calls.length, 1)
})

test("does not silently choose between duplicate exact session matches", (t) => {
  const match = {
    id: "ses_one", title: "run glg/repo#1", agent: "build",
    location: { directory: fs.mkdtempSync(path.join(os.tmpdir(), "repo.issue-1-")) },
  }
  match.location.directory = fs.realpathSync(match.location.directory)
  t.after(() => fs.rmSync(match.location.directory, { recursive: true, force: true }))
  const { root, env } = fixture(t, [match, { ...match, id: "ses_two" }])
  const prompt = path.join(root, "prompt.md")
  fs.writeFileSync(prompt, "Do not launch a duplicate.")

  const result = run(root, [
    "start", "--title", match.title, "--directory", match.location.directory,
    "--agent", "build", "--prompt-file", prompt,
  ], env)

  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /multiple matching sessions/)
})

test("refuses to start a new worker in a dirty worktree without a matching session", (t) => {
  const { root, state, env } = fixture(t)
  const directory = path.join(root, "dirty-worktree")
  fs.mkdirSync(directory)
  spawnSync("git", ["init", "-q", directory])
  fs.writeFileSync(path.join(directory, "existing-change.txt"), "preserve this work")
  const prompt = path.join(root, "prompt.md")
  fs.writeFileSync(prompt, "Do not overwrite the existing implementation.")

  const result = run(root, [
    "start", "--title", "run glg/repo#1", "--directory", directory,
    "--agent", "build", "--prompt-file", prompt,
  ], env)

  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /worktree .* is dirty and has no matching OpenCode session/)
  assert.equal(JSON.parse(fs.readFileSync(state, "utf8")).sessions.length, 0)
})

test("follow-ups target the requested session and waits use the session wait endpoint", (t) => {
  const { root, state, env } = fixture(t)
  const prompt = path.join(root, "correction.md")
  fs.writeFileSync(prompt, "Fix the failing assertion and report the check.")

  const followup = run(root, ["prompt", "ses_exact", "--prompt-file", prompt], env)
  assert.equal(followup.status, 0, followup.stderr || followup.stdout)
  const wait = run(root, ["wait", "ses_exact"], env)
  assert.equal(wait.status, 0, wait.stderr || wait.stdout)
  assert.match(wait.stdout, /ses_exact idle/)

  const { calls } = JSON.parse(fs.readFileSync(state, "utf8"))
  assert.equal(calls[0][1], "post")
  assert.equal(calls[0][2], "/api/session/ses_exact/prompt")
  assert.equal(calls[1][2], "/api/experimental/session/ses_exact/wait")
})

test("session listing follows cursors and returns a complete result set", (t) => {
  const { root, state, env } = fixture(t, [
    { id: "ses_one", title: "run glg/repo#1", location: { directory: "/tmp/one" } },
    { id: "ses_two", title: "run glg/repo#2", location: { directory: "/tmp/two" } },
  ])

  const result = run(root, ["list", "--search", "run"], env)

  assert.equal(result.status, 0, result.stderr || result.stdout)
  assert.deepEqual(JSON.parse(result.stdout).data.map(({ id }) => id), ["ses_one", "ses_two"])
  assert.match(JSON.parse(fs.readFileSync(state, "utf8")).calls[1][2], /cursor=page-2/)
})
