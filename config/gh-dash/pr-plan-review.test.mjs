import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import test from "node:test"

test("Plannotator PR action opens in a named Rex tab", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pr-plan-review-test-"))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const repo = path.join(root, "github", "fixture", "repo")
  const bin = path.join(root, "bin")
  fs.mkdirSync(repo, { recursive: true })
  fs.mkdirSync(bin)
  const executable = (name, source) => fs.writeFileSync(
    path.join(bin, name), `#!/usr/bin/env node\n${source}\n`, { mode: 0o755 },
  )
  executable("git", `
const args = process.argv.slice(2)
if (args[0] === "-C" && args[1] !== process.env.FIXTURE_REPO) process.exit(2)
if (args.includes("rev-parse")) console.log(process.env.FIXTURE_REPO)
else process.exit(1)
`)
  executable("gh", `console.log("https://github.com/fixture/repo/pull/42")`)
  executable("plannotator", "process.exit(0)")
  executable("rex", `
const fs = require("node:fs")
const args = process.argv.slice(2)
if (args[0] === "client" && args[1] === "ls") console.log(JSON.stringify({clients: [{client_id: "client:review", info: {kind: "app"}, connection_state: "connected", session_ids: []}]}))
else if (args[0] === "-C" && args[2] === "do") console.log("null")
else if (args[0] === "ls") console.log(JSON.stringify({sessions: []}))
else if (args[0] === "new") {
  fs.writeFileSync(process.env.FIXTURE_LAUNCH, JSON.stringify(args))
  console.log(JSON.stringify({session_id: "session:review"}))
} else if (args[0] === "session" && args[1] === "inspect") {
  console.log(JSON.stringify({windows: [{window_id: "window:review", label: "fixture-repo--plannotator-pr-42", focused_block_id: "block:review"}]}))
} else process.exit(1)
`)

  const result = spawnSync("bash", [
    fileURLToPath(new URL("./pr-plan-review", import.meta.url)),
    "42", "fixture/repo", `hex:${Buffer.from("~/github/fixture/repo").toString("hex")}`,
  ], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      HOME: root,
      FIXTURE_REPO: repo,
      FIXTURE_LAUNCH: path.join(root, "launch.json"),
    },
  })
  assert.equal(result.status, 0, result.stderr || result.stdout)
  const launchArgs = JSON.parse(fs.readFileSync(path.join(root, "launch.json"), "utf8"))
  assert.ok(launchArgs.includes("fixture-repo--plannotator-pr-42"))
  assert.deepEqual(launchArgs.slice(-3), [
    "plannotator", "review", "https://github.com/fixture/repo/pull/42",
  ])
})

test("gh-dash Rex actions contain no tmux fallback", () => {
  const config = fs.readFileSync(
    fileURLToPath(new URL("./config.yml", import.meta.url)), "utf8",
  )
  assert.match(config, /agent-fix/)
  assert.match(config, /agent-review/)
  assert.match(config, /pr-plan-review/)
  assert.doesNotMatch(config, /tmux|workmux/)
})
