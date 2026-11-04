---
name: plannotator-annotate
description: Annotate a file, folder, or URL in Plannotator and handle returned feedback.
disable-model-invocation: true
---

# Annotate in Plannotator

Use an exposed Plannotator tool when its schema supports the requested action;
otherwise run `plannotator annotate <path-or-url>` in the foreground and wait.
Resolve a prose target to a concrete path before launching. Quote paths with
spaces. Run the command yourself rather than asking the user to paste it.

For approval of a plan or document, add `--gate --json`. Plain annotation has no
Approve button; `--json` alone does not enable approval.

Act on returned annotations within the user's authorized scope. An approval with
notes accepts the document; carry the notes forward without treating them as a
revision request. Empty output or `{"decision":"dismissed"}` means the session
closed without feedback: acknowledge and stop. Neither dismissal nor document
approval authorizes implementation, commits, or publication.

In OpenCode, the plugin owns `/plannotator-annotate`. The explicit shell fallback
is `/plannotator-annotate-cli`; do not install a competing native command.
