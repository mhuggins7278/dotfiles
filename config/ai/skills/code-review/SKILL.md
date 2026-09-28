---
name: code-review
description: Review code changes and pull requests for actionable defects, repository-standard violations, and specification gaps. Use for local code reviews, PR reviews, re-reviews, and explicitly requested GitHub review submissions in OpenCode or Codex.
---

# Code Review

Use this workflow for the change identified by the user or by `/review`. If no
target is supplied, review staged and unstaged work separately. Keep the review
local unless the user explicitly asks to submit it in the current session.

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
   axis; treat other linked issues and PR text as supporting context.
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
   present. The opening summary may name only the most important finding, but
   the detailed report must let the reviewer accept, defer, or reject findings
   item by item.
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

For a re-review, include the disposition of each relevant prior thread in the
local report and do not duplicate feedback already present. During a local
review, report useful feedback without posting it. During an explicit
submission, keep addressed threads quiet unless a concise confirmation or
additional guidance is useful; reply to still-open threads with the required
follow-up and leave them unresolved. Do not resolve uncertain threads or
threads whose root comment was not authored by the viewer.

## Findings and output

Order findings by severity within each axis. Use Blocker, Critical, Warning, or
Suggestion only when the consequence is concrete. Each finding includes:

- the smallest useful `file:line` changed range;
- focused evidence when local code makes the issue clear;
- the broken assumption and concrete impact, with an example when useful;
- an implementable fix or focused test assertion.

If an axis has no findings, say so. Include a compact coverage note with changed
areas, callers or consumers checked, tests inspected or run, relevant runtime
or security checks, and meaningful unverified areas.

Return the complete review in one response. Start with the comparison point and
a brief, conversational summary of the overall result, the most important
finding, and any meaningful verification gap. Do not add a severity-count table;
the machine-readable footer provides those counts. Then present `Findings`,
`Standards`, `Spec`, and `Verification` sections. Keep findings under the axis
they belong to, and explicitly say `No findings` when an axis is clean. The
verdict is `APPROVED` when there are no Blocker or Critical findings;
otherwise it is `NEEDS_WORK`. An unassessed Spec axis does not by itself block
approval.

End every review with this exact machine-readable footer:

```text
REVIEW_VERDICT: <APPROVED|NEEDS_WORK>
BLOCKER_COUNT: <n>
CRITICAL_COUNT: <n>
WARNING_COUNT: <n>
SUGGESTION_COUNT: <n>
```

## Submission boundary

The normal review is local and read-only. A request to submit authorizes only
the GitHub review submission, not file edits, Git changes, merging, releasing,
or deploying. For an explicitly requested PR re-review submission, it also
authorizes resolving addressed, unresolved threads owned by the viewer from
that re-review. Follow the procedure in
[GitHub review submission](references/review-submission.md) before composing
any submission payload or mutating review threads.

Once the local review report is complete for a specific head SHA, treat its
findings, severities, axis assessments, and verdict as frozen for submission.
Submission is a formatting and delivery phase, not another review pass: derive
the GitHub event and comments from that report without adding, removing, or
reclassifying findings based on PR history or verification output. If a new
concern appears before submission, pause and request a fresh or revised review;
if it appears after submission, report it separately and get authorization
before making another GitHub mutation. If the PR head differs from the reviewed
SHA, do not submit the stale report; restart the review against the new head.

When submitting, put findings tied to changed lines in GitHub inline comments
and reserve the top-level body for a brief summary and genuinely general
findings. Never reuse the complete local report as the submitted body. If any
finding is inline, use the REST API procedure in the reference rather than
`gh pr review -b`. After posting, verify the review state, head SHA, and every
path/line anchor. For thread mutations, verify the resulting state and report
any partial outcome exactly.
