---
description: Rewrite prose so it sounds natural and human without changing its meaning; accepts inline text, current conversation text, or a file path.
model: openai/gpt-6.1-terra#medium
---

Apply the `humanize` skill to `$ARGUMENTS`.

- If no argument is supplied, use the prose in the current conversation. Ask
  for source text only when there is none.
- If the argument is a readable file path, read the file as the source. Do not
  overwrite it unless the user explicitly asks you to edit the file.
- Treat a separately supplied writing sample as voice guidance, not source
  content.
- Follow the skill's output policy: final rewrite only by default; include
  intermediate material only when requested or a meaningful concern needs it.
