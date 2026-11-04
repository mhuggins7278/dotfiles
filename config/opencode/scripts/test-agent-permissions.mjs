import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import test from "node:test"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const config = JSON.parse(fs.readFileSync(path.join(root, "opencode.json"), "utf8"))

function profile(name) {
  const text = fs.readFileSync(path.join(root, "agents", `${name}.md`), "utf8")
  const frontmatter = text.split("---")[1]
  const rules = [...frontmatter.matchAll(
    /- action: (.+)\n\s+resource: (.+)\n\s+effect: (allow|ask|deny)/g,
  )].map(([, action, resource, effect]) => ({
    action: action.replaceAll('"', ""),
    resource: resource.replaceAll('"', ""),
    effect,
  }))
  return { text, rules: [...config.permissions, ...rules] }
}

function matches(value, pattern) {
  const expression = pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replaceAll("*", ".*").replaceAll("?", ".")
  return new RegExp(`^${expression}$`).test(value)
    || (pattern.endsWith(" *") && value === pattern.slice(0, -2))
}

function effect(rules, action, resource) {
  return rules.filter((rule) => matches(action, rule.action)
    && matches(resource, rule.resource)).at(-1)?.effect ?? "ask"
}

for (const name of ["conductor", "ticket-worker"]) {
  test(`${name} blocks normal and alternate Git publication spellings`, () => {
    const { rules } = profile(name)
    for (const command of [
      "git commit -m example", "git push origin main",
      "git -C /example/repo commit -m example",
      "git -c core.hooksPath=/example push origin main",
    ]) assert.equal(effect(rules, "shell", command), "deny", command)
  })

  test(`${name} does not automatically approve raw GitHub API mutations`, () => {
    const { rules } = profile(name)
    for (const command of [
      'gh api graphql -f query="mutation { example }"',
      "gh api --method POST repos/example/repo/issues",
      "gh api --method GET /graphql -f query=mutation",
    ]) assert.notEqual(effect(rules, "shell", command), "allow", command)
    assert.equal(effect(rules, "shell", "gh issue edit 1 --body example"), "deny")
  })
}

test("conductor cannot edit or auto-approve arbitrary shell editing", () => {
  const { rules } = profile("conductor")
  assert.equal(effect(rules, "edit", "/example/repo/src/index.ts"), "deny")
  assert.equal(effect(rules, "shell", "python3 -c example"), "ask")
  assert.equal(effect(rules, "shell", "git status --short"), "allow")
  assert.equal(effect(rules, "shell", "git add src/index.ts"), "allow")
  assert.equal(effect(rules, "subagent", "publisher"), "deny")
  for (const worker of ["ticket-worker", "reporter", "explore"]) {
    assert.equal(effect(rules, "subagent", worker), "allow")
  }
})

test("conductor handoff commands are individually allowed while formatting still asks", () => {
  const { rules } = profile("conductor")
  for (const command of [
    "git status --short", "git diff -- total.mjs",
    "node --test total.test.mjs", "git diff --check", "git add -- total.mjs",
  ]) assert.equal(effect(rules, "shell", command), "allow", command)
  assert.equal(effect(rules, "shell", "printf 'handoff complete\\n'"), "ask")
})

test("coding worker remains able to edit and cannot recursively dispatch", () => {
  const { rules, text } = profile("ticket-worker")
  assert.equal(effect(rules, "edit", "/example/repo/src/index.ts"), "allow")
  assert.equal(effect(rules, "subagent", "general"), "deny")
  assert.match(text, /model: openai\/gpt-6\.1-sol#high/)
  assert.match(text, /mode: all/)
})

test("strong reviewer has read-only project and notes access", () => {
  const { rules, text } = profile("reporter")
  assert.match(text, /model: openai\/gpt-6\.1-sol#high/)
  assert.equal(effect(rules, "edit", "/example/repo/src/index.ts"), "deny")
  assert.equal(effect(rules, "edit", `${process.env.HOME}/github/mhuggins7278/notes/daily.md`), "deny")
  assert.equal(effect(rules, "shell", "node --test total.test.mjs"), "allow")
})

test("managed skill sources are explicitly registered", () => {
  assert.ok(config.skills.includes("~/.dotfiles/config/ai/skills"))
})

function commandTemplate(text) {
  const frontmatter = text.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n/)
  assert.ok(frontmatter, "command must have frontmatter")
  return text.slice(frontmatter[0].length).trim()
}

function assertCompatibleCommand(native, fallback) {
  if (native !== undefined) {
    assert.equal(commandTemplate(native), commandTemplate(fallback),
      "installer compatibility wrapper must match its explicit CLI fallback")
  }
}

test("Plannotator installer wrappers match their explicit CLI fallbacks", () => {
  assert.ok(config.plugins.some((plugin) => typeof plugin === "string"
    && plugin.startsWith("@plannotator/opencode@")))
  for (const name of ["annotate", "last", "review"]) {
    const fallback = fs.readFileSync(
      path.join(root, "commands", `plannotator-${name}-cli.md`), "utf8",
    )
    assert.ok(commandTemplate(fallback).includes(`plannotator ${name} $ARGUMENTS`))
    const native = path.join(root, "commands", `plannotator-${name}.md`)
    assertCompatibleCommand(fs.existsSync(native) ? fs.readFileSync(native, "utf8") : undefined,
      fallback)
  }
})

test("Plannotator compatibility checks reject divergent native command bodies", () => {
  const fallback = "---\ndescription: CLI fallback\n---\nRun the approved command.\n"
  const compatible = "---\ndescription: Installer wrapper\n---\nRun the approved command.\n"
  assert.doesNotThrow(() => assertCompatibleCommand(undefined, fallback))
  assert.doesNotThrow(() => assertCompatibleCommand(compatible, fallback))
  assert.throws(() => assertCompatibleCommand(
    compatible.replace("Run the approved command.", "Run a different command."), fallback,
  ), /installer compatibility wrapper must match/)
})
