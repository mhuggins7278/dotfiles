import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

test("launches selected project item with exact context and rejects invalid input", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agent-triage-test-"))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const dir = path.join(root, "config/gh-projects-tui")
  fs.mkdirSync(dir, { recursive: true })
  fs.mkdirSync(path.join(root, "scripts"))
  const launcher = path.join(dir, "agent-triage")
  fs.copyFileSync(fileURLToPath(new URL("./agent-triage", import.meta.url)), launcher)
  const capture = path.join(root, "args")
  const rexWindow = path.join(root, "scripts/rex-window")
  fs.writeFileSync(rexWindow, '#!/usr/bin/env bash\nprintf "%s\\n" "$@" > "$CAPTURE"\n', { mode: 0o755 })
  const env = { ...process.env, CAPTURE: capture }
  const args = ["42", "org/repo", "org", "7", "PVT_abc", "PVTI_xyz", "github.com"]
  execFileSync("bash", [launcher, ...args], { env })
  const result = fs.readFileSync(capture, "utf8")
  assert.match(result, /triage-github.com-org-7/)
  assert.match(result, /triage-org-repo-42/)
  assert.match(result, /project ID: PVT_abc; item ID: PVTI_xyz/)
  assert.match(result, /GitHub host github.com/)
  assert.match(result, /issue-triage skill/)
  for (const invalid of [
    ["x", ...args.slice(1)],
    [args[0], "org/repo;bad", ...args.slice(2)],
    [...args.slice(0, 5), "", args[6]],
    [...args.slice(0, 6), "github.com;bad"],
  ]) {
    assert.notEqual(spawnSync("bash", [launcher, ...invalid], { env }).status, 0)
  }
})
