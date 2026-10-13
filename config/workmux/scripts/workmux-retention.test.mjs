import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import test from "node:test"

for (const script of ["issue-agent", "pr-reviewer"]) {
  for (const status of [0, 1, 130]) {
    test(`${script} exit ${status} cleans up normal exits without starting another shell`, (t) => {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), "workmux-retain-"))
      t.after(() => fs.rmSync(root, { recursive: true, force: true }))
      const marker = path.join(root, "worktree-content")
      fs.writeFileSync(marker, "retained")
      fs.writeFileSync(path.join(root, "opencode"), `#!/bin/sh\nprintf '%s\\n' "$@" > "$FIXTURE_ROOT/agent-args"\nexit ${status}\n`, { mode: 0o755 })
      fs.writeFileSync(path.join(root, "workmux"), '#!/bin/sh\nprintf "%s\\n" "$@" > "$FIXTURE_ROOT/workmux-args"\n', { mode: 0o755 })
      const shell = path.join(root, "fixture-shell")
      fs.writeFileSync(shell, '#!/bin/sh\ntouch "$FIXTURE_ROOT/session-retained"\n', { mode: 0o755 })
      const result = spawnSync("bash", [fileURLToPath(new URL(script, import.meta.url)), "--prompt", "one prompt"], { cwd: root, encoding: "utf8", env: { ...process.env, PATH: `${root}:${process.env.PATH}`, SHELL: shell, FIXTURE_ROOT: root } })
      assert.equal(result.status, status)
      const prompt = script === "pr-reviewer" ? "/review one prompt" : "one prompt"
      assert.equal(fs.readFileSync(path.join(root, "agent-args"), "utf8"), `--prompt\n${prompt}\n`)
      const workmuxArgs = path.join(root, "workmux-args")
      if (status === 0 || status === 130) {
        assert.equal(fs.readFileSync(workmuxArgs, "utf8"), "close\n")
      } else {
        assert.match(result.stderr, /failed.*retained/)
        assert.equal(fs.existsSync(workmuxArgs), false)
      }
      assert.equal(fs.existsSync(path.join(root, "session-retained")), false)
      assert.equal(fs.readFileSync(marker, "utf8"), "retained")
    })
  }

  test(`${script} reports failed session cleanup without a fallback shell`, (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "workmux-close-failure-"))
    t.after(() => fs.rmSync(root, { recursive: true, force: true }))
    fs.writeFileSync(path.join(root, "opencode"), '#!/bin/sh\nexit 0\n', { mode: 0o755 })
    fs.writeFileSync(path.join(root, "workmux"), '#!/bin/sh\nexit 1\n', { mode: 0o755 })
    const shell = path.join(root, "fixture-shell")
    fs.writeFileSync(shell, '#!/bin/sh\ntouch "$FIXTURE_ROOT/extra-shell"\n', { mode: 0o755 })
    const result = spawnSync("bash", [fileURLToPath(new URL(script, import.meta.url)), "--prompt", "one prompt"], { cwd: root, encoding: "utf8", env: { ...process.env, PATH: `${root}:${process.env.PATH}`, SHELL: shell, FIXTURE_ROOT: root } })
    assert.equal(result.status, 1)
    assert.match(result.stderr, /session cleanup failed/)
    assert.equal(fs.existsSync(path.join(root, "extra-shell")), false)
  })
}

for (const injected of [false, true]) {
  test(`issue-agent ${injected ? "injected" : "stored"} prompt reaches OpenCode exactly once`, (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "workmux-issue-prompt-"))
    t.after(() => fs.rmSync(root, { recursive: true, force: true }))
    fs.mkdirSync(path.join(root, ".workmux"))
    fs.writeFileSync(path.join(root, ".workmux/PROMPT-issue-123.md"), "/workon fixture/repo#123\n")
    fs.writeFileSync(path.join(root, "git"), '#!/bin/sh\nprintf "issue-123\\n"\n', { mode: 0o755 })
    fs.writeFileSync(path.join(root, "opencode"), '#!/bin/sh\nprintf "%s\\n" "$@" > "$FIXTURE_ROOT/agent-args"\n', { mode: 0o755 })
    fs.writeFileSync(path.join(root, "workmux"), '#!/bin/sh\nexit 0\n', { mode: 0o755 })
    const args = []
    if (injected) args.push("--prompt", "/workon fixture/repo#123")
    const result = spawnSync("bash", [fileURLToPath(new URL("issue-agent", import.meta.url)), ...args], {
      cwd: root, encoding: "utf8", env: { ...process.env, PATH: `${root}:${process.env.PATH}`, FIXTURE_ROOT: root },
    })
    assert.equal(result.status, 0, result.stderr)
    assert.equal(fs.readFileSync(path.join(root, "agent-args"), "utf8"), "--prompt\n/workon fixture/repo#123\n")
  })
}
