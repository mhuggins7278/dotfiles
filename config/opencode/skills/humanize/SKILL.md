---
name: humanize
description: Rewrite AI-sounding prose into natural human writing while preserving meaning, facts, structure, and voice. Use when the user asks to humanize, de-AI, naturalize, or make text sound less like AI.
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
   [the pattern reference](references/patterns.md). Do not rewrite a passage
   merely because it is grammatical, formal, or polished. Preserve specific
   details, mixed feelings, genuine asides, dated references, and defensible
   first-person choices.
4. Write a draft rewrite. Preserve the source's coverage and logical structure,
   including paragraph, section, and list order where practical. Do not add
   names, sources, quotes, anecdotes, opinions, or facts that were not supplied.
5. Ask: "What makes the below so obviously AI generated?" Identify any
   remaining tells briefly, including a rhythm that is too tidy or a claim that
   sounds invented.
6. Revise into the final rewrite. Use simple constructions, concrete language,
   varied sentence lengths, and the appropriate register. For technical,
   legal, encyclopedic, or reference writing, plain and neutral is the human
   voice; do not add personality where it does not belong.

## Hard checks for the final rewrite

- Preserve the original meaning and level of certainty.
- Do not turn an unsupported claim into a sourced claim or present speculation
  as fact. If a source claim is questionable, preserve it and mention the
  concern in the audit rather than silently repairing it.
- Remove chatbot framing, signposting, filler, generic conclusions, and
  collaborative artifacts unless the source intentionally needs them.
- Use active voice when it makes the actor clearer, but do not flatten every
  passive construction.
- Use `is`, `are`, and `has` when they are the natural choice.
- The final rewrite must contain no em dashes, en dashes, or double hyphens used
  as dashes. Replace them with a period, comma, colon, parentheses, or a
  restructured sentence.
- Prefer straight quotation marks and omit decorative emoji or mechanical
  boldface unless the user's format specifically requires them.
- Read the final aloud mentally. Remove any remaining slogan, symmetrical
  contrast, forced rule of three, synonym cycling, or suspiciously even rhythm.

## Output

Return these sections unless the user asks for a different format:

### Draft rewrite

The first pass, with the original coverage and structure intact.

### Still-AI audit

One to three brief bullets answering what still sounds generated and what the
final pass will change. Do not invent evidence or cite a source that was not
provided.

### Final rewrite

The revised passage. Scan it once more for an em dash (U+2014), an en dash
(U+2013), and `--` before returning it.

### Changes

Optionally summarize the main edits in one short paragraph. Do not add this
section when it would merely repeat the audit.

Do not overwrite a source file during this workflow. If the user names a file,
read it and return the rewrite in the response. Edit or write a file only when
the user explicitly asks for that action.
