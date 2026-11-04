import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import test from "node:test"

test("rex-window reuses a named session and does not duplicate an existing tab", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "rex-window-test-"))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const bin = path.join(root, "bin")
  fs.mkdirSync(bin)
  fs.writeFileSync(path.join(bin, "rex"), `#!/usr/bin/env node
const fs = require("node:fs")
const statePath = process.env.FIXTURE_STATE
const state = fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, "utf8")) : {windows: []}
const args = process.argv.slice(2)
if (args[0] === "-C" && args[2] === "do") {
  state.focusedSession = args.find((arg) => arg.startsWith("session_id="))
  state.focusedWindow = args.find((arg) => arg.startsWith("window_id="))
  state.focusCount = (state.focusCount || 0) + 1
  fs.writeFileSync(statePath, JSON.stringify(state))
  console.log("null")
} else if (args[0] === "client" && args[1] === "ls") {
  console.log(JSON.stringify({clients: [{
    client_id: "client:test",
    info: {kind: "app"},
    connection_state: "connected",
    session_ids: process.env.REX_SESSION ? [process.env.REX_SESSION] : [],
  }]}))
} else if (args[0] === "ls") console.log(JSON.stringify({sessions: state.session ? [{session_id: "session:test", label: state.session}] : []}))
else if (args[0] === "new") {
  state.session = args[1]
  state.newArgs = args
  state.windows = [{
    window_id: "window:task",
    label: args[args.indexOf("--window") + 1],
    focused_block_id: "block:task",
  }]
  state.launches = (state.launches || 0) + 1
  fs.writeFileSync(statePath, JSON.stringify(state))
  console.log(JSON.stringify({session_id: "session:test"}))
} else if (args[0] === "session" && args[1] === "inspect") {
  console.log(JSON.stringify({windows: state.windows}))
} else if (args[0] === "window" && args[1] === "new") {
  const label = args[4]
  state.windows.push({window_id: "window:task", label, focused_block_id: "block:task"})
  state.launches = (state.launches || 0) + 1
  fs.writeFileSync(statePath, JSON.stringify(state))
  console.log(JSON.stringify({window_id: "window:task", block_ids: ["block:task"]}))
} else process.exit(1)
`, { mode: 0o755 })
  fs.writeFileSync(path.join(bin, "fixture-command"), "#!/bin/sh\nexit 0\n", { mode: 0o755 })

  const script = fileURLToPath(new URL("./rex-window", import.meta.url))
  const args = [script, "--session", "issue-123", "--tab", "api--issue-123", "--cwd", root, "--", "fixture-command"]
  const env = {
    ...process.env,
    PATH: `${bin}:${process.env.PATH}`,
    FIXTURE_STATE: path.join(root, "state.json"),
  }
  const first = spawnSync("bash", args, { encoding: "utf8", env })
  assert.equal(first.status, 0, first.stderr || first.stdout)
  assert.match(first.stdout, /Rex tab: api--issue-123/)
  const second = spawnSync("bash", args, { encoding: "utf8", env })
  assert.equal(second.status, 0, second.stderr || second.stdout)
  assert.match(second.stdout, /Rex tab already exists/)
  const state = JSON.parse(fs.readFileSync(env.FIXTURE_STATE, "utf8"))
  assert.equal(state.launches, 1)
  assert.equal(state.focusCount, 2)
  assert.equal(state.focusedSession, "session_id=session:test")
  assert.equal(state.focusedWindow, "window_id=window:task")
  assert.ok(!state.newArgs.includes("--keep-open"))
  assert.deepEqual(state.windows.map(({label}) => label), ["api--issue-123"])
})
