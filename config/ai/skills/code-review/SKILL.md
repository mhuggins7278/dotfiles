---
name: code-review
description: Review code changes and pull requests for actionable defects, repository-standard violations, and specification gaps. Use for local code reviews, PR reviews, re-reviews, and explicitly requested GitHub review submissions in OpenCode, Claude, or Codex.
---

# Code Review

Use this workflow for the change identified by the user or by `/review`. If no
target is supplied, review staged and unstaged work separately. Keep the review
local unless the user explicitly asks to submit it in the current session.

Ordinary direct reviews run in the main session using the current harness's
tools; no named agent, model override, or registration is required. For
parent/conductor implementation, follow
[coordinator](../coordinator/SKILL.md)'s stronger read-only reviewer routing.
A user-requested separate reviewer may also use this workflow when available.
Do not describe main-session self-review as independent.

In either mode, do not edit the reviewed repository or alter Git state, including
staging, switching branches, or committing. Run only checks that preserve that
state; report checks requiring changes as unverified. Notes capture is separate
and requires an explicit request. Delegated review returns findings to the
coordinator, not fixes or external mutations. These are workflow constraints,
not a permission sandbox.

## Review process

1. Establish a fixed comparison point from the supplied commit, branch, tag, or
   PR. Inventory every changed file and hunk before evaluating findings.
2. Read applicable instructions and the directly related implementation,
   callers, consumers, tests, configuration, and specification. Widen the
   review when a change touches shared APIs, persistence, auth, secrets,
   concurrency, deployment, or an unclear contract. Load any matching
   domain-specific skill and follow its review and validation checks (for
   example, `glg-database` for GLG Epiquery SQL).
   For PRs, read the PR description and any clearly linked originating issue or
   specification. Use an identified originating specification for the Spec
   axis; treat other linked issues and PR text as supporting context. For every
   PR, apply the [PR template review](references/pr-template-review.md) before
   deciding the review event.
3. For a PR re-review after new commits, fetch the current PR head SHA and review
   the exact checked-out head against the intended base. Fetch review threads
   and the authenticated viewer identity through GraphQL. Treat an unresolved
   thread as prior feedback from this reviewer only when its root review comment
   was authored by the viewer. Read each complete thread and classify its
   concern as addressed, still open, or uncertain/not verifiable. Follow the
   read-only query procedure in the
   [GitHub review submission](references/review-submission.md).
   `isOutdated` is context, not proof that a concern is fixed. If the head
   changes during review, restart against the new head rather than acting on
   stale conclusions.
4. Complete a first-pass review before writing the verdict. Reconcile every
   changed file and applicable coverage area: changed control flow, public or
   shared contracts, callers and consumers, error and async paths, boundary
   cases, related tests, and runtime, security, data, configuration, and
   deployment effects. For each area, record a concrete finding or that it was
   checked with no actionable issue. Inspect all callers when manageable; if
   sampling is necessary, state its boundary and why it is sufficient. For
   conditional lookups and assignments, trace the no-row or failure path: check
   whether an initialized fallback survives when a query returns no result,
   and verify that this fallback is intended.
5. Report every concrete, actionable defect introduced, exposed, or materially
   worsened by the change, including Warning and Suggestion findings. Do not
   stop after finding enough Blocker or Critical issues to determine the
   verdict, or omit lower-severity issues because a higher-severity issue is
   present. Include each finding in the PR review artifact so the reviewer can
   accept, defer, or reject findings item by item.
6. Assess two independent axes:
   - **Standards:** correctness, repository rules, security, reliability,
     maintainability, and realistic regression risk.
   - **Spec:** missing or incorrect behavior and unrequested scope, when a
     specification was supplied.
7. Inspect and run relevant documented checks when safe and useful. Do not
   invent commands, claim unobserved results, or require broad testing for a
   narrow change. Do not report unrelated pre-existing problems or turn style
   preferences into findings. A complete review means every relevant area was
   checked, not that every area must have a finding.

For every PR review submission, check for unresolved inline review threads from
the authenticated viewer, including threads from earlier review rounds. When
new commits are available, read each complete eligible thread and classify its
concern as addressed, still open, or uncertain/not verifiable. Include relevant
prior-thread dispositions and any exact planned replies or resolutions in the
PR review response; do not duplicate feedback already present. Keep addressed
threads quiet unless a concise confirmation or additional guidance is useful;
resolve addressed threads as part of submitting the review without requiring a
separate user request. Reply to still-open threads with the required follow-up
and leave them unresolved. Do not resolve uncertain threads or threads whose
root comment was not authored by the viewer.

## Findings and output

Order findings by severity within each axis. Use Blocker, Critical, Warning, or
Suggestion only when the consequence is concrete. Each finding includes:

- the smallest useful `file:line` changed range;
- focused evidence when local code makes the issue clear;
- the broken assumption and concrete impact, with an example when useful;
- an implementable fix or focused test assertion.

For a PR review, the response itself is the canonical, submission-ready review
artifact. Render the exact event, reviewed PR/head SHA, complete top-level body,
and every inline comment with its path, line or range, side, and full body. Put
all actionable findings and their evidence, impact, severity, and fix direction
in these fields; do not first produce a separate local report or append a
separate submission preview. For re-reviews, include the exact planned thread
replies and resolutions in the same response. Do not include local-only
`Standards`, `Spec`, `Verification`, coverage sections, or the machine-readable
footer in the PR review artifact. Keep review notes that are not part of the
GitHub review out of the response. If there are no findings, say so in the
top-level body and include no inline comments.

For PR review artifacts, use the event the user requested. If they did not
specify one, use `REQUEST_CHANGES` for `NEEDS_WORK` and `APPROVE` for
`APPROVED`. The verdict is `APPROVED` when there are no Blocker or Critical
findings and the PR template review does not prevent approval; otherwise it is
`NEEDS_WORK`. If template applicability or completeness cannot be verified,
explain the uncertainty and use `COMMENT` rather than approval unless other
findings warrant `REQUEST_CHANGES`. Do not produce an approval when the
template review prevents it, even if requested; explain the conflict. An
unassessed Spec axis does not by itself block approval.

For reviews without a PR submission target, return the complete local report in
one response. Start with the comparison point and a brief, conversational
summary, then present `Findings`, `Standards`, `Spec`, and `Verification`
sections. Keep findings under their axis, say `No findings` for a clean axis,
and include a compact coverage note with changed areas, callers or consumers
checked, tests inspected or run, relevant runtime or security checks, and
meaningful unverified areas. End with this exact machine-readable footer:

```text
REVIEW_VERDICT: <APPROVED|NEEDS_WORK>
BLOCKER_COUNT: <n>
CRITICAL_COUNT: <n>
WARNING_COUNT: <n>
SUGGESTION_COUNT: <n>
```

## Submission boundary

The normal review is local and read-only. A request to submit authorizes the
GitHub review submission and, when earlier viewer-authored inline threads exist,
resolving the unresolved threads determined to be addressed by the current
changes. This is part of submitting the review and does not require a separate
request. It does not authorize file edits, Git changes, merging, releasing, or
deploying. Follow the procedure in
[GitHub review submission](references/review-submission.md) before composing
any submission payload or mutating review threads.

Compose the PR review artifact during the review and freeze its event, head SHA,
body, comments, and any planned thread actions. When the user later asks to
submit after seeing the artifact, send it as-is: do not create another summary,
ask for a second approval, or change its content. If review and submission are
requested together, show the artifact and wait for a later submit request. If
the PR head differs from the reviewed SHA, restart the review instead of
submitting stale feedback. If a new concern appears before submission, revise
and show the review artifact again; if it appears after submission, report it
separately and get authorization before another GitHub mutation.

Put findings tied to changed lines in inline comments and reserve the
top-level body for a brief summary and genuinely general findings. If any
finding is inline, use the REST API procedure in the reference rather than
`gh pr review -b`. Follow the
[GitHub review submission](references/review-submission.md) for comment
placement, thread handling, and post-submission verification.
