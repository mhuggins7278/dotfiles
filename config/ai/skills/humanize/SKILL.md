---
name: humanize
description: Rewrite AI-sounding prose in the user's natural voice while preserving meaning and facts. Use for an explicit humanizing rewrite; return only the final text unless explanation is requested or a meaningful concern needs flagging.
---

# Humanize writing

Edit prose, not facts. This skill removes recognizable AI writing patterns and
rebuilds the passage in a natural voice. It is not a fact-checker, plagiarism
detector, or permission to invent supporting detail.

## Workflow

1. Read the source for its meaning, claims, structure, register, and any details
   that make it sound like a real person wrote it.
2. If the user provides a voice sample, read it before rewriting. Match its
   sentence rhythm, word choice, paragraph openings, punctuation, recurring
   phrases, and approach to transitions. Do not make the rewrite more polished
   or formal than the sample.
3. Audit for clusters of the patterns in
   [the pattern reference](references/patterns.md) as heuristics, not rules that
   override source fidelity or voice. In particular, its blanket punctuation
   suggestions do not override the preservation checks below. Do not rewrite
   a passage merely because it is grammatical, formal, or polished. Preserve
   specific details, mixed feelings, genuine asides, dated references, and defensible
   first-person choices.
4. Write a draft rewrite. Preserve the source's coverage and logical structure,
   including paragraph, section, and list order where practical. Do not add
   names, sources, quotes, anecdotes, opinions, or facts that were not supplied.
5. Review the draft silently for remaining formulaic phrasing, overly tidy
   rhythm, unsupported claims, and drift from the user's voice. A polished
   sentence is not by itself evidence that it needs changing.
6. Revise into the final rewrite. Use simple constructions, concrete language,
   varied sentence lengths, and the appropriate register. For technical,
   legal, encyclopedic, or reference writing, plain and neutral is the human
   voice; do not add personality where it does not belong.

## Hard checks for the final rewrite

- Preserve the original meaning and level of certainty.
- Do not turn an unsupported claim into a sourced claim or present speculation
   as fact. If a source claim is questionable, preserve it and mention the
   concern briefly when it matters rather than silently repairing it.
- Remove chatbot framing, signposting, filler, generic conclusions, and
  collaborative artifacts unless the source intentionally needs them.
- Use active voice when it makes the actor clearer, but do not flatten every
  passive construction.
- Use `is`, `are`, and `has` when they are the natural choice.
- Preserve intentional punctuation, formatting, and quirks that belong to the
  user's voice. Change mechanical decoration when it gets in the way, not to
  enforce a universal ban on dashes, quotation styles, or emoji.
- Read the final aloud mentally. Remove any remaining slogan, symmetrical
  contrast, forced rule of three, synonym cycling, or suspiciously even rhythm.

## Output

Return only the final rewrite by default, without a preamble, intermediate
draft, audit, or change summary. If the user requests drafts, an audit, or an
explanation, provide the requested material in a useful format and length, not
a fixed number of sections or bullets. Flag a meaningful factual concern or
unavoidable ambiguity briefly when needed; do not manufacture a concern to
justify extra output. Do not invent evidence or cite an unsupplied source.

Do not overwrite a source file during this workflow. If the user names a file,
read it and return the rewrite in the response. Edit or write a file only when
the user explicitly asks for that action.
