# GitHub Review Submission

Use submission and mutation procedures only when the user explicitly asks to
submit the review. That request also authorizes checking earlier
viewer-authored inline threads and resolving those clearly addressed by the
current changes; no separate resolution request is needed. The PR review
response is the canonical submission artifact;
it contains the event, reviewed head SHA, complete top-level body, all inline
comments, and any planned re-review thread actions. When the user asks to
submit after seeing the artifact, send it unchanged without an additional
preview or confirmation step. If the user asks to review and submit in one
request, show the artifact first and wait for a later submit request. If the
head SHA has changed, do not submit; repeat the review against the new head. The
read-only query procedure in `PR Re-Review Threads` may be used to inspect prior
feedback without submission.

## Comment Placement

Classify every finding before composing the GitHub payload:

- **Inline:** A defect whose cause or impact is tied to a specific changed diff
  line or contiguous changed range. Put the detailed finding and fix direction
  in the `comments` array.
- **General:** A cross-file, PR-level, process, or otherwise unanchorable issue.
  Put it in the top-level review body without a pseudo-location such as
  `file:line`.

For an inline comment, use the repository-relative `path`, the file `line`, and
`side` (`RIGHT` for the new version, `LEFT` for deleted code). Use `start_line`
and `start_side` only for a contiguous multi-line range. `line` is a file line
number, not a diff position. Verify every anchor against the PR diff and use
the exact PR head SHA. Do not anchor a finding to an unchanged line merely to
make it inline.

If a finding involves related callers or consumers, anchor it to the changed
line that introduces the defect and explain the related code in the inline
comment. Keep each inline comment focused on one finding. Do not duplicate
inline findings in the top-level body.

The top-level body should contain only a brief, conversational summary of the
overall result and most important risk, followed by any genuinely general
findings that cannot be anchored to a changed line. Do not include local
`Findings`, `Standards`, `Spec`, or `Verification` headings, a verification
report, or the machine-readable footer. Do not repeat detailed inline findings
or use mechanical text such as “three findings are attached.” The review
response must show this exact body and the full inline comments from the outset;
do not transform an earlier report into a different submission summary.

## API Submission

When any finding is inline, submit the exact review artifact through the GitHub
REST API rather than `gh pr review -b`:

```bash
gh api --method POST "repos/{owner}/{repo}/pulls/{number}/reviews" --input - <<'JSON'
{
  "commit_id": "<head-sha>",
  "event": "REQUEST_CHANGES",
  "body": "The change needs work because the new conversion can fail after existing assignments have been deleted.",
  "comments": [
    {
      "path": "src/example.ts",
      "line": 42,
      "side": "RIGHT",
      "body": "**Critical**: Explain the concrete impact and the implementable fix."
    }
  ]
}
JSON
```

Use `RIGHT` for added or modified lines and `LEFT` for deleted lines. JSON
`\n` escapes are decoded into real line breaks by GitHub. Never submit literal
`\\n` text, which renders as a hard-to-read blob.

Use the event selected in the review artifact: `APPROVE`, `REQUEST_CHANGES`, or
`COMMENT`. Never fall back to a top-level blob after an inline submission fails;
correct the payload or report the submission failure. After posting, fetch the
created review and its review comments and confirm the state, head SHA, and every
path/line anchor before reporting success.

## PR Re-Review Threads

Use this procedure when new commits are available after an earlier review. A
re-review must use the current PR head SHA and the exact code checked out at
that SHA. If the head changes while the review is in progress, stop and repeat
the evaluation against the new head before mutating GitHub.

Fetch the authenticated reviewer identity and all review threads through
GraphQL. Paginate `reviewThreads`; paginate a thread's `comments` connection as
well if it has more than 100 comments. The root comment is the comment whose
`replyTo` is null. Only an unresolved thread whose root comment author matches
the authenticated viewer is eligible for this reviewer's automatic resolution.
Read the entire conversation and classify each eligible thread as addressed,
still open, or uncertain/not verifiable. `isOutdated` is context only and must
not be used as the resolution decision. Skip threads where `viewerCanResolve`
is false.

Example query shape:

```bash
gh api graphql --paginate --slurp \
  -F owner='{owner}' -F repo='{repo}' -F number=123 \
  -f query='
    query($owner: String!, $repo: String!, $number: Int!, $endCursor: String) {
      viewer { login }
      repository(owner: $owner, name: $repo) {
        pullRequest(number: $number) {
          reviewThreads(first: 100, after: $endCursor) {
            nodes {
              id
              isResolved
              isOutdated
              viewerCanResolve
              path
              line
              comments(first: 100) {
                nodes {
                  id
                  body
                  author { login }
                  replyTo { id }
                  path
                  line
                  url
                }
                pageInfo { hasNextPage endCursor }
              }
            }
            pageInfo { hasNextPage endCursor }
          }
        }
      }
    }
  '
```

Post any necessary follow-up feedback before resolving a thread. Use the
existing submitted review for new inline findings. For a reply that belongs to
an existing thread, use its root comment's REST comment ID:

```bash
gh api --method POST \
  "repos/{owner}/{repo}/pulls/{number}/comments/{comment-id}/replies" \
  -f body='Concise follow-up feedback.'
```

Resolve only threads classified as addressed:

```bash
gh api graphql \
  -F threadId='<thread-node-id>' \
  -f query='
    mutation($threadId: ID!) {
      resolveReviewThread(input: {threadId: $threadId}) {
        thread { id isResolved }
      }
    }
  '
```

The mutation resolves the entire conversation, not an individual comment. Do
not resolve a thread merely because it is outdated, because a matching line no
longer exists, or because it contains a comment from the viewer when another
reviewer's root comment owns the thread. Never call `unresolveReviewThread` as
part of a re-review.

After all mutations, re-query the affected thread IDs and verify that each is
resolved, belongs to the intended PR, and was evaluated against the reported
head SHA. Report resolved, still-open, skipped, and failed thread IDs
separately when the operation is partial.
