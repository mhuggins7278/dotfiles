import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import test from "node:test"

for (const lane of ["new", "closed", "open"]) {
  test(`agent-fix ${lane} lane invokes the shared workon skill with bounded authorization`, (t) => {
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
else if (args[0] === "ls-remote" || args[0] === "show-ref") process.exit(2)
`)
    executable("gh", `
const args = process.argv.slice(2)
if (args[0] === "issue") console.log("123")
else if (args[0] === "repo") console.log("main")
else process.exit(1)
`)
    executable("workmux", `
const fs = require("node:fs")
const path = require("node:path")
const args = process.argv.slice(2)
if (args[0] === "list") {
  console.log(JSON.stringify(process.env.FIXTURE_LANE === "new" ? [] : [{
    branch: "issue-123", path: process.env.FIXTURE_WORKTREE,
    is_open: process.env.FIXTURE_LANE === "open",
  }]))
} else {
  const flag = args[0] === "send" ? "--file" : "--prompt-file"
  const promptPath = args[args.indexOf(flag) + 1]
  fs.writeFileSync(path.join(process.env.FIXTURE_ROOT, "launch.json"),
    JSON.stringify({args, promptPath, prompt: fs.readFileSync(promptPath, "utf8")}))
}
`)
    const result = spawnSync("bash", [
      fileURLToPath(new URL("./agent-fix", import.meta.url)),
      "123", "fixture/repo", repo,
    ], {
      cwd: root, encoding: "utf8", env: {
        ...process.env, PATH: `${root}:${process.env.PATH}`, TMPDIR: root,
        FIXTURE_ROOT: root, FIXTURE_REPO: repo,
        FIXTURE_WORKTREE: worktree, FIXTURE_LANE: lane,
      },
    })
    assert.equal(result.status, 0, result.stderr || result.stdout)
    const launch = JSON.parse(fs.readFileSync(path.join(root, "launch.json"), "utf8"))
    assert.equal(launch.prompt.split("\n")[0], "/workon fixture/repo#123")
    assert.match(launch.prompt, /Invoke the workon skill before implementing; load and follow its instructions in this session/)
    assert.match(launch.prompt, /Work in this prepared lane/)
    assert.match(launch.prompt, /staged, uncommitted human-review handoff/)
    assert.match(launch.prompt, /Commit and PR publication are separate user requests/)
    assert.equal(fs.existsSync(launch.promptPath), false)
    if (lane === "open") {
      assert.deepEqual(launch.args.slice(0, 3), ["send", "issue-123", "--file"])
    } else {
      assert.deepEqual(launch.args.slice(0, 2), ["add", "issue-123"])
      assert.equal(launch.args[launch.args.indexOf("--agent") + 1], "issue-orchestrator")
      assert.equal(launch.args.includes("--open-if-exists"), lane === "closed")
      assert.equal(launch.args.includes("--prompt-file-only"), lane === "closed")
    }
  })
}
