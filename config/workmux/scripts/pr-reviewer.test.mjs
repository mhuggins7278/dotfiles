import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import test from "node:test"

const scenarios = ["pr-reviewer", "issue-agent"].flatMap((flow) =>
  ["argument", "equals argument", "workmux file"].flatMap((promptSource) =>
    (flow === "pr-reviewer" ? ["legacy", "command"] : ["legacy"])
      .map((promptFormat) => ({ flow, promptSource, promptFormat })),
  ),
)

for (const { flow, promptSource, promptFormat } of scenarios) {
  const script = fileURLToPath(new URL(`./${flow}`, import.meta.url))
  test(`${flow} routes the ${promptFormat} ${promptSource} without an agent profile`, (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "pr-reviewer-test-"))
    t.after(() => fs.rmSync(root, { recursive: true, force: true }))

    const home = path.join(root, "home")
    fs.mkdirSync(home)

    const executable = (name, source) => fs.writeFileSync(
      path.join(root, name), `#!/usr/bin/env node\n${source}\n`, { mode: 0o755 },
    )
    executable("opencode", `
const fs = require("node:fs")
fs.writeFileSync(process.env.ARGS_FILE, JSON.stringify(process.argv.slice(2)))
process.exit(130)
`)
    executable("workmux", "process.exit(0)")

    let cwd = root
    const args = []
    const prompt = promptFormat === "command"
      ? "/review https://github.com/example/repo/pull/42"
      : "Review PR #42 in example/repo"
    const expectedPrompt = flow === "pr-reviewer" && promptFormat === "legacy"
      ? `/review ${prompt}`
      : prompt
    if (promptSource === "argument") {
      args.push("--prompt", prompt)
    } else if (promptSource === "equals argument") {
      args.push(`--prompt=${prompt}`)
    } else {
      const branch = "review-pr-42"
      cwd = path.join(root, "repo")
      fs.mkdirSync(path.join(cwd, ".workmux"), { recursive: true })
      const init = spawnSync("git", ["init", "-b", branch, cwd], { encoding: "utf8" })
      assert.equal(init.status, 0, init.stderr)
      fs.writeFileSync(
        path.join(cwd, ".workmux", `PROMPT-${branch}.md`),
        prompt,
      )
    }

    const argsFile = path.join(root, "captured-args.json")
    const result = spawnSync(script, args, {
      cwd,
      encoding: "utf8",
      env: {
        ...process.env,
        ARGS_FILE: argsFile,
        HOME: home,
        PATH: `${root}:${process.env.PATH}`,
      },
    })

    assert.equal(result.status, 130, result.stderr || result.stdout)
    const expectedArgs = flow === "issue-agent" && promptSource === "equals argument"
      ? [`--prompt=${expectedPrompt}`]
      : ["--prompt", expectedPrompt]
    assert.deepEqual(JSON.parse(fs.readFileSync(argsFile, "utf8")), expectedArgs)
  })
}
