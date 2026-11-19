import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import test from "node:test"

const run = (command, args, options = {}) => {
  const result = spawnSync(command, args, { encoding: "utf8", ...options })
  assert.equal(result.status, 0, result.stderr || result.stdout)
  return result.stdout.trim()
}

for (const scenario of ["isolated", "reuse", "dirty", "stale"]) test(`agent-review ${scenario}`, (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agent-review-test-"))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const bare = path.join(root, "remote.git")
  const repo = path.join(root, "repo with spaces")
  const bin = path.join(root, "bin")
  fs.mkdirSync(bin)
  run("git", ["init", "--bare", "--initial-branch=main", bare])
  run("git", ["clone", bare, repo])
  run("git", ["-C", repo, "config", "user.name", "Fixture"])
  run("git", ["-C", repo, "config", "user.email", "fixture@example.com"])
  fs.writeFileSync(path.join(repo, "README.md"), "base\n")
  run("git", ["-C", repo, "add", "README.md"])
  run("git", ["-C", repo, "commit", "-m", "base"])
  run("git", ["-C", repo, "push", "origin", "HEAD:main"])
  run("git", ["-C", repo, "switch", "-c", "pr-head"])
  fs.writeFileSync(path.join(repo, "feature.txt"), "review this\n")
  run("git", ["-C", repo, "add", "feature.txt"])
  run("git", ["-C", repo, "commit", "-m", "PR head"])
  const headSha = run("git", ["-C", repo, "rev-parse", "HEAD"])
  run("git", ["-C", repo, "push", "origin", "HEAD:refs/pull/42/head"])
  run("git", ["-C", repo, "switch", "main"])
  const existing = path.join(root, "existing issue lane")
  if (scenario !== "isolated") {
    run("git", ["-C", repo, "worktree", "add", existing, "pr-head"])
    if (scenario === "dirty") fs.writeFileSync(path.join(existing, "feature.txt"), "local changes\n")
    if (scenario === "stale") {
      fs.writeFileSync(path.join(existing, "extra.txt"), "local commit\n")
      run("git", ["-C", existing, "add", "extra.txt"])
      run("git", ["-C", existing, "commit", "-m", "local commit"])
    }
  }
  run("git", ["-C", repo, "remote", "set-url", "origin", "https://github.com/fixture/repo.git"])

  fs.writeFileSync(path.join(bin, "gh"), `#!/usr/bin/env node
console.log(["main", process.env.FIXTURE_HEAD, "https://github.com/fixture/repo/pull/42", "pr-head", "fixture/repo"].join("\\t"))
`, { mode: 0o755 })
  const wtPath = run("which", ["wt"])
  fs.writeFileSync(path.join(bin, "wt"), `#!/bin/sh
printf '%s\\n' "$*" >> "$FIXTURE_WT_LOG"
exec "${wtPath}" "$@"
`, { mode: 0o755 })
  fs.writeFileSync(path.join(bin, "rex"), `#!/usr/bin/env node
const fs = require("node:fs")
const args = process.argv.slice(2)
if (args[0] === "client" && args[1] === "ls") console.log(JSON.stringify({clients: [{client_id: "client:review", info: {kind: "app"}, connection_state: "connected", session_ids: []}]}))
else if (args[0] === "-C" && args[2] === "do") console.log("null")
else if (args[0] === "ls") console.log(JSON.stringify({sessions: []}))
else if (args[0] === "new") {
  fs.writeFileSync(process.env.FIXTURE_REX_LOG, JSON.stringify(args))
  console.log(JSON.stringify({session_id: "session:review"}))
} else if (args[0] === "session" && args[1] === "inspect") {
  console.log(JSON.stringify({windows: [{window_id: "window:review", label: "fixture-repo--review-pr-42", focused_block_id: "block:review"}]}))
} else process.exit(1)
`, { mode: 0o755 })

  const config = path.join(root, "worktrunk.toml")
  fs.writeFileSync(config, `worktree-path = "{{ repo_path }}/../{{ repo }}.{{ branch | sanitize }}"\n[[pre-start]]\nshould-not-run = "exit 97"\n`)
  const wtLog = path.join(root, "wt.log")
  const rexLog = path.join(root, "rex.json")
  const result = spawnSync("bash", [
    fileURLToPath(new URL("./agent-review", import.meta.url)),
    "42", "fixture/repo", repo,
  ], {
    cwd: root, encoding: "utf8", env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      WORKTRUNK_CONFIG_PATH: config,
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: `url.${bare}.insteadOf`,
      GIT_CONFIG_VALUE_0: "https://github.com/fixture/repo.git",
      FIXTURE_HEAD: headSha,
      FIXTURE_WT_LOG: wtLog,
      FIXTURE_REX_LOG: rexLog,
    },
  })
  if (scenario === "dirty" || scenario === "stale") {
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, scenario === "dirty" ? /not clean/ : /does not match PR head/)
    assert.equal(fs.existsSync(rexLog), false)
    assert.equal(fs.existsSync(`${repo}.review-pr-42`), false)
    return
  }
  assert.equal(result.status, 0, result.stderr || result.stdout)

  if (scenario === "reuse") {
    const launchArgs = JSON.parse(fs.readFileSync(rexLog, "utf8"))
    assert.equal(launchArgs[launchArgs.indexOf("--cwd") + 1], fs.realpathSync(existing))
    assert.ok(launchArgs.includes("/review https://github.com/fixture/repo/pull/42"))
    assert.equal(fs.existsSync(`${repo}.review-pr-42`), false)
    return
  }

  const worktree = `${repo}.review-pr-42`
  assert.equal(run("git", ["-C", worktree, "rev-parse", "HEAD"]), headSha)
  assert.equal(run("git", ["-C", worktree, "status", "--porcelain"]), "")
  assert.match(fs.readFileSync(wtLog, "utf8"), /--no-hooks/)
  const launchArgs = JSON.parse(fs.readFileSync(rexLog, "utf8"))
  assert.ok(launchArgs.includes("fixture-repo--review-pr-42"))
  const commandIndex = launchArgs.indexOf("--") + 1
  assert.match(launchArgs[commandIndex], /config\/gh-dash\/pr-review-agent$/)
  assert.deepEqual(launchArgs.slice(commandIndex + 1), [
    repo,
    fs.realpathSync(worktree),
    "review-pr-42",
    headSha,
    "https://github.com/fixture/repo/pull/42",
  ])
})

test("review command delegates to the shared read-only review skill", () => {
  const command = fs.readFileSync(
    fileURLToPath(new URL("../opencode/commands/review.md", import.meta.url)), "utf8",
  )
  const template = command.split("---").slice(2).join("---").trim()
  assert.equal(template, "Use the `code-review` skill to review the change identified by $ARGUMENTS.")
})
