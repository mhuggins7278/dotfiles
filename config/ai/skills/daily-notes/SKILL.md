---
name: daily-notes
description: Capture or update daily notes and task state. Use for explicit note capture, status changes, completion, or lightweight review; use exec-assistant for judgment.
---

# Daily Notes

Own quick, factual updates to today's daily note. The task-file status is the
source of truth; daily-note sections are its planning view.

## Route the request

- **Capture or status change**: load [task-model.md](references/task-model.md),
  then classify the user's natural language and update the task file and daily
  note together.
- **Lightweight review**: load
  [lightweight-review.md](references/lightweight-review.md) and inspect only
  today's linked tasks unless the user asks for a vault-wide result.
- **Prioritization or recommendation**: use `exec-assistant`; do not mutate
  notes from that skill without loading this one first.
- **Morning brief, meeting processing, or timecard**: use `morning`,
  `meeting-notes`, or `timecard` respectively. A status flag alone is not a
  request to fetch transcripts or create notes.
- **End-of-day review, other weekly summaries, or broad vault cleanup**: load the
  notes vault's `AGENTS.md` and applicable `CLAUDE.md` workflow explicitly. Use
  `~/github/mhuggins7278/notes` as the repository path; a separate session is only
  needed when its project-specific tools or independent control require it.

## Capture workflow

1. Resolve today's path with `obsidian daily:path` and read it before editing.
2. Load the task model for any task, waiting, owed, completion, or section
   mutation. Use the lightweight-review reference for a review request.
3. Classify the update without forcing the user into a form. Ask only when
   ambiguity changes ownership, section, or whether a new linked note is needed.
4. Make surgical edits to the resolved note and task file. Preserve frontmatter,
   existing sections, and unrelated content.
5. Re-read the changed files and confirm the requested entry, status, and
   backlink are present. Reply with a brief factual confirmation.

## Canonical locations

- Daily notes: `dailies/YYYY-MM-DD.md`, resolved through `obsidian daily:path`
- Task notes: `work/tasks/<slug>.md`
- Meeting notes: `meetings/YYYY-MM-DD-Title.md`

Use `date` for current dates. Never infer a date from conversation context.

## Shared ownership

This skill owns the daily-note structure, task status semantics, natural capture
classification, backlinks, and one-off Obsidian operations. The notes vault owns
long-form orchestration. Keep those responsibilities separate.
