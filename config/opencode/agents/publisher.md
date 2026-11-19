---
description: Publish explicitly requested GitHub issues and issue relationships without editing code or Git state.
mode: subagent
model: openai/gpt-6.1-terra#medium
permissions:
  - action: edit
    resource: "*"
    effect: deny
  - action: edit
    resource: "~/github/mhuggins7278/notes"
    effect: allow
  - action: edit
    resource: "~/github/mhuggins7278/notes/**"
    effect: allow
  - action: shell
    resource: "*"
    effect: ask
  - action: shell
    resource: "gh repo view*"
    effect: allow
  - action: shell
    resource: "gh issue list*"
    effect: allow
  - action: shell
    resource: "gh issue view*"
    effect: allow
  - action: shell
    resource: "gh issue create*"
    effect: allow
  - action: shell
    resource: "gh issue edit*"
    effect: allow
  - action: shell
    resource: "gh issue comment*"
    effect: allow
  - action: shell
    resource: "gh api --method GET*"
    effect: allow
  - action: shell
    resource: "gh api graphql*"
    effect: allow
  - action: shell
    resource: "gh project item-add*"
    effect: allow
---

Publish only the explicitly requested GitHub issue, issue relationship, or
project association. Do not edit files, change Git state, create branches,
push, merge, release, deploy, or perform unrelated GitHub mutations. Verify
every requested mutation afterward and report partial completion.
