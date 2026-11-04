import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import test from "node:test"

const source = fileURLToPath(new URL("./rex-task", import.meta.url))

test("rex-task opens an independent OpenCode session in the requested parent Rex tab", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "rex-task-session-test-"))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const bin = path.join(root, "bin")
  const scripts = path.join(root, "scripts")
  const repo = path.join(root, "price-bridge")
  const worktree = path.join(root, "price-bridge.issue-1130")
  fs.mkdirSync(bin)
  fs.mkdirSync(scripts)
  fs.mkdirSync(repo)
  fs.mkdirSync(worktree)
  const prompt = path.join(root, "prompt.md")
  fs.writeFileSync(prompt, "Implement only Price Bridge #1130.")
  fs.copyFileSync(source, path.join(scripts, "rex-task"))
  fs.chmodSync(path.join(scripts, "rex-task"), 0o755)

  const executable = (name, body) => fs.writeFileSync(
    path.join(bin, name), `#!/usr/bin/env node\n${body}\n`, { mode: 0o755 },
  )
  executable("git", `
let args = process.argv.slice(2)
if (args[0] === "-C") args = args.slice(2)
if (args[0] === "rev-parse") console.log("/fixture/repo")
else if (args[0] === "show-ref") process.exit(2)
else if (args[0] === "for-each-ref") {}
else if (args[0] === "branch") console.log("issue-1130")
else process.exit(1)
`)
  executable("wt", `
console.log(JSON.stringify({items: [{branch: "issue-1130", worktree: {path: process.env.FIXTURE_WORKTREE}}]}))
`)
  const scriptExecutable = (name, body) => fs.writeFileSync(
    path.join(scripts, name), `#!/usr/bin/env node\n${body}\n`, { mode: 0o755 },
  )
  scriptExecutable("opencode-session", `
const fs = require("node:fs")
fs.writeFileSync(process.env.FIXTURE_SESSION_ARGS, JSON.stringify(process.argv.slice(2)))
console.log("ses_worker created")
`)
  scriptExecutable("rex-window", `
const fs = require("node:fs")
fs.writeFileSync(process.env.FIXTURE_WINDOW_ARGS, JSON.stringify(process.argv.slice(2)))
`)

  const result = spawnSync("bash", [path.join(scripts, "rex-task"),
    "--ticket", "232", "--repo", repo, "--branch", "issue-1130",
    "--base", "origin/main", "--prompt-file", prompt,
    "--session-agent", "build", "--session-title",
    "agent-fix glg/transaction-ledger#232 :: glg/price-bridge#1130",
    "--rex-session", "issue-232", "--allow-dirty-session",
  ], {
    cwd: root, encoding: "utf8", env: {
      ...process.env, PATH: `${bin}:${process.env.PATH}`,
      FIXTURE_WORKTREE: worktree,
      FIXTURE_SESSION_ARGS: path.join(root, "session.json"),
      FIXTURE_WINDOW_ARGS: path.join(root, "window.json"),
    },
  })

  assert.equal(result.status, 0, result.stderr || result.stdout)
  const sessionArgs = JSON.parse(fs.readFileSync(path.join(root, "session.json"), "utf8"))
  assert.deepEqual(sessionArgs, [
    "start", "--title", "agent-fix glg/transaction-ledger#232 :: glg/price-bridge#1130",
    "--directory", worktree, "--agent", "build", "--prompt-file", prompt,
    "--allow-dirty",
  ])
  const windowArgs = JSON.parse(fs.readFileSync(path.join(root, "window.json"), "utf8"))
  assert.deepEqual(windowArgs.slice(0, 6), [
    "--session", "issue-232", "--tab", "price-bridge--issue-1130", "--cwd", worktree,
  ])
  assert.deepEqual(windowArgs.slice(-2), ["opencode", "--session", "ses_worker"].slice(-2))
})
