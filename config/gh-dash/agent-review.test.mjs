import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import test from "node:test"

for (const retained of [false, true]) {
  test(`agent-review ${retained ? "retained" : "new"} lane selects the shared read-only skill`, (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "agent-review-test-"))
    t.after(() => fs.rmSync(root, { recursive: true, force: true }))
    const repo = path.join(root, "repo with spaces")
    fs.mkdirSync(repo)
    const executable = (name, source) => fs.writeFileSync(
      path.join(root, name), `#!/usr/bin/env node\n${source}\n`, { mode: 0o755 },
    )
    executable("git", `
let args = process.argv.slice(2)
if (args[0] === "-C") args = args.slice(2)
if (args[0] === "rev-parse") console.log(args[1] === "HEAD" ? "fixed-head" : process.env.FIXTURE_REPO)
else if (args[0] === "remote") console.log("origin")
else if (args[0] === "show-ref") process.exit(process.env.FIXTURE_RETAINED === "true" ? 0 : 1)
else if (args[0] === "config" && args.includes("--get")) console.log(args.includes("--bool") ? "true" : "git@github.com:fixture/repo.git")
else if (!["status", "fetch", "config"].includes(args[0])) process.exit(1)
`)
    executable("gh", `
console.log("feature\\tmain\\tfixed-head\\thttps://github.com/fixture/repo/pull/42")
`)
    executable("workmux", `
const fs = require("node:fs")
const args = process.argv.slice(2)
if (args[0] === "path") console.log(process.env.FIXTURE_REPO)
else if (args[0] === "add") fs.writeFileSync(process.env.ARGS_FILE, JSON.stringify(args))
else process.exit(1)
`)
    const argsFile = path.join(root, "launch.json")
    const result = spawnSync("bash", [
      fileURLToPath(new URL("./agent-review", import.meta.url)),
      "42", "fixture/repo", repo,
    ], {
      cwd: root, encoding: "utf8", env: {
        ...process.env, PATH: `${root}:${process.env.PATH}`,
        FIXTURE_REPO: repo, FIXTURE_RETAINED: String(retained),
        ARGS_FILE: argsFile,
      },
    })
    assert.equal(result.status, 0, result.stderr || result.stdout)
    const args = JSON.parse(fs.readFileSync(argsFile, "utf8"))
    assert.equal(args[args.indexOf("--agent") + 1], "pr-reviewer")
    assert.equal(args.includes("--open-if-exists"), retained)
    const prompt = args[args.indexOf("--prompt") + 1]
    assert.equal(prompt, "/review https://github.com/fixture/repo/pull/42")
  })
}

test("review command delegates to the skill without duplicating its procedure", () => {
  const command = fs.readFileSync(
    fileURLToPath(new URL("../opencode/commands/review.md", import.meta.url)), "utf8",
  )
  const template = command.split("---").slice(2).join("---").trim()
  assert.equal(template, "Use the `code-review` skill to review the change identified by $ARGUMENTS.")
})
