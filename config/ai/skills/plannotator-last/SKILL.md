---
name: plannotator-last
description: Annotate the last assistant response in Plannotator and apply returned feedback.
disable-model-invocation: true
---

# Annotate the Last Response

Send no commentary before opening the review: a preamble can become the response
being annotated. Use an exposed Plannotator tool if it supports this action;
otherwise run `plannotator last` with the supplied arguments in the foreground.

Use returned feedback to revise the response. Approval with notes is acceptance
with guidance, not a request to rewrite. Empty output or
`{"decision":"dismissed"}` means no feedback: acknowledge and stop. Do not start
implementation or publication merely because the review was approved or closed.

In OpenCode, the plugin owns `/plannotator-last`. The explicit shell fallback is
`/plannotator-last-cli`. Run it yourself, without asking the user to invoke shell
syntax.
