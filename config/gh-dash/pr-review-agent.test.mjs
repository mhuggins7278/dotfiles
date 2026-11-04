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

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pr-review-cleanup-test-"))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const repo = path.join(root, "repo")
  const reviewPath = path.join(root, "repo.review-pr-42")
  const bin = path.join(root, "bin")
  fs.mkdirSync(repo)
  fs.mkdirSync(bin)
  run("git", ["init", "-q", "-b", "main", repo])
  run("git", ["-C", repo, "config", "user.name", "Fixture"])
  run("git", ["-C", repo, "config", "user.email", "fixture@example.com"])
  fs.writeFileSync(path.join(repo, "README.md"), "review fixture\n")
  run("git", ["-C", repo, "add", "README.md"])
  run("git", ["-C", repo, "commit", "-m", "fixture"])
  run("git", ["-C", repo, "worktree", "add", "-b", "review-pr-42", reviewPath, "main"])
  run("git", ["-C", repo, "config", "branch.review-pr-42.opencode-review", "true"])
  const sha = run("git", ["-C", reviewPath, "rev-parse", "HEAD"])
  fs.writeFileSync(path.join(bin, "opencode"), `#!/bin/sh\nexit "\${FIXTURE_AGENT_STATUS:-0}"\n`, { mode: 0o755 })
  const config = path.join(root, "worktrunk.toml")
  fs.writeFileSync(config, `worktree-path = "{{ repo_path }}/../{{ repo }}.{{ branch | sanitize }}"\n`)
  return { root, repo, reviewPath, sha, bin, config }
}

function executeReview(fixtureData, agentStatus = "0") {
  return spawnSync("bash", [
    fileURLToPath(new URL("./pr-review-agent", import.meta.url)),
    fixtureData.repo,
    fixtureData.reviewPath,
    "review-pr-42",
    fixtureData.sha,
    "https://github.com/fixture/repo/pull/42",
  ], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${fixtureData.bin}:${process.env.PATH}`,
      WORKTRUNK_CONFIG_PATH: fixtureData.config,
      FIXTURE_AGENT_STATUS: agentStatus,
    },
  })
}

test("clean pinned PR review worktree and branch are removed after OpenCode exits", (t) => {
  const f = fixture(t)
  const result = executeReview(f)
  assert.equal(result.status, 0, result.stderr || result.stdout)
  assert.match(result.stdout, /removed review worktree and branch review-pr-42/)
  assert.equal(fs.existsSync(f.reviewPath), false)
  assert.equal(spawnSync("git", ["-C", f.repo, "show-ref", "--verify", "--quiet", "refs/heads/review-pr-42"]).status, 1)
})

test("dirty review worktree is retained instead of force-removed", (t) => {
  const f = fixture(t)
  fs.writeFileSync(path.join(f.reviewPath, "notes.txt"), "preserve this\n")
  const result = executeReview(f)
  assert.equal(result.status, 1)
  assert.match(result.stderr, /worktree has uncommitted changes/)
  assert.equal(fs.existsSync(path.join(f.reviewPath, "notes.txt")), true)
  assert.equal(spawnSync("git", ["-C", f.repo, "show-ref", "--verify", "--quiet", "refs/heads/review-pr-42"]).status, 0)
})

test("review worktree cleanup runs after a nonzero OpenCode exit", (t) => {
  const f = fixture(t)
  const result = executeReview(f, "7")
  assert.equal(result.status, 7)
  assert.equal(fs.existsSync(f.reviewPath), false)
})
