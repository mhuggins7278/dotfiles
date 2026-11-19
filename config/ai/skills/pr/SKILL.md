---
name: pr
description: Create or update a GitHub pull request. Use when the user explicitly asks to open, push, submit, or share a PR for review.
disable-model-invocation: true
---

# Pull Requests

The request to create or update a PR authorizes the push and GitHub mutation
needed for that PR. It does not authorize merging, releasing, or deploying. If
the user asks only for preparation, keep the work local.

Publish committed work only. If requested implementation changes are still
staged, unstaged, or untracked, stop and direct the user to
[commit](../commit/SKILL.md); do not stage or commit them as part of `/pr`.
Unrelated local work may remain, but keep it out of publication and do not claim
checks on a dirty worktree verify the committed revision. Material changes to
the reviewed diff or comparison base require renewed human review before push.

## Context

Resolve the repository's default branch with:

```bash
gh repo view --json defaultBranchRef --jq '.defaultBranchRef.name'
```

Honor a user-specified merge target or the implementation/review handoff's
target; otherwise use the default branch. Inspect status, commits, and the diff
against the actual target before publishing. If unrelated history or an
incompatible base requires code or Git-history changes, report the blocker
rather than silently rewriting the reviewed branch during publication.

Find and use the repository's PR template when one exists. Preserve its
structure, headings, prompts, and checkboxes; fill them in rather than replacing
the template with a newly structured body. Fit the summary, changes, and testing
information into the template's existing sections. Use the default structure
below only when the repository has no PR template. Run documented checks
relevant to the change, but do not install dependencies or run unrelated suites
by default. Record exact commands and results, including meaningful checks
that were unavailable.

For a repository under `~/github/glg/`, read
`~/.dotfiles/config/opencode/references/glg-workflow.md` before creating or
updating the PR. It owns branch naming, production tracking, and project rules.

Use conversation context and the inspected diff to write the description. When
there is no repository PR template, a useful default structure is `Summary`,
`Changes`, and `Testing`; explain why before implementation details, and include
a before/after comparison for UI or performance changes. Keep the title concise
(72 characters or fewer).
If the user asks to open the PR in a browser, use `gh pr create --web` with the
prepared title and body; otherwise use the normal create/update flow below.

## Issue links

Identify the originating issue from the request, `/workon` handoff, or verified
branch/PR context before composing the description. A branch name alone is a
clue, not proof: verify the issue and its repository. If the intended issue is
unclear, ask rather than guess or silently omit it.

For every issue this PR fully fixes, put a closing reference in the PR description,
outside code fences. Use `Fixes #<issue-number>` for issues in this repository;
use `Fixes <owner>/<repository>#<number>` for issues in another repository. Do
not use a closing reference for issues that are only related to the PR:

```text
## Linked issues

Fixes #<issue-number>
Fixes <owner>/<repository>#<number>
```

Use `No linked issue: exploratory work` when appropriate. GitHub only applies
closing keywords when merging into the default branch. For an intentional
non-default target, preserve that target, use non-closing issue references, and
record the later issue-completion step. After creation or update, fetch the PR
with:

```bash
gh pr view <number> --json baseRefName,body,closingIssuesReferences,isDraft,url
```

For a default-branch target, compare `closingIssuesReferences` with every
intended closing issue, including its repository. If GitHub does not recognize
an intended link, correct and recheck it; if it remains unrecognized, report
the exact issue and do not claim that merging will close it. For a non-default
target, report the later issue-completion step instead.

## Workon delivery PRs

For `/workon` delivery, prepare one final PR per affected repository after review
and verification. The `review-worktrees` workflow owns the local Plannotator
handoff and feedback loop. Its approval is not publication authorization.
Default to draft PRs unless the user requests ready-for-review publication.
Cross-link repository PRs and include merge targets, reviewed revisions, check
evidence and remaining acceptance gaps in their descriptions.
Search for an existing PR on the delivery branch and update it. Preserve the
parent reference and revision-qualified included child issues. For an issue with
remaining child or cross-repository work, keep the parent open; use closing
references only when this PR's merge fulfills the issue. Cross-repository
children and the parent complete only after all required merge outcomes are
verified. Local implementation/integration does not authorize a push or PR
publication by itself.

## Completion

Push and create or update the PR only after compiling the title, summary,
evidence, linked issues, and any repository-required sections. Return the PR
URL. Fetch it afterward and verify the title, base branch, body, issue-closing
references, and draft state; a successful push alone is not completion.
