# GLG Workflow Rules

These rules apply when working in any repository under `~/github/glg/`.
The repository-discovery rules also apply when inspecting a GLG-owned
repository from another project.

## GLG Repository Discovery

When a task needs source code from a GLG-owned repository, use a local checkout
as the source of truth:

1. Identify the exact `glg/<repo>` from the user's context, an issue or PR, or
   the current repository's references. If the name is ambiguous, use GitHub
   CLI repository metadata (such as `gh repo view` or `gh repo list`) to resolve
   it; do not search GitHub for source code.
2. Check the current checkout, any path supplied in context, the sibling of the
   current repository root, and `~/github/glg/<repo>`. Verify a candidate's
   `origin` points to the expected `glg/<repo>` before using it.
3. If no matching local checkout exists, clone with `gh repo clone` into a new
   sibling directory beside the current repository root. For example:

   ```bash
   repo_root=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
   gh repo clone glg/<repo> "$(dirname "$repo_root")/<repo>"
   ```

   Never overwrite an occupied destination; choose another unused sibling path
   if necessary.
4. Inspect and search source files in that local checkout. Do not use `gh api`,
   GitHub code search, or remote file views as the default way to inspect
   source. If local discovery or cloning is blocked by missing access,
   authentication, or network access, report the blocker instead of silently
   switching to remote source search.

## Branch Naming

When creating GLG branches, use lowercase letters, numbers and hyphens only.
Slashes break testing-environment promotion. Use `issue-<number>` for ordinary
issue lanes and `epic-<parent-id>` for epic integration branches. Temporary
workers use descriptive hyphenated names and start from current epic changes.

## Implementation tracking

Implementation in a GLG repository requires a valid open associated issue
before the first code edit, commit or PR. Accept a user-provided issue or create
one after planning and before implementation within the user's authorization.
Fetch it with `gh issue view`; a closed or unrelated issue is insufficient.
Created GLG issues are unassigned by default and added to project 92. Read-only
investigation and explicitly authorized internal documentation do not require
manufacturing an implementation issue.

For `/workon` epics, child issues stay open until their PRs merge; the parent
closes when every repository is done.

## Project Tagging

Default GitHub Project: **`glg` project `92` (`Enterprise Integration`)**

- When using `gh issue create --project`, use the name `"Enterprise Integration"` (not the numeric ID)
- When using `gh project item-add`, use `92` and `--owner glg`

For issues created for work already underway, including companion issues, set
the project's Status to `In progress` immediately after adding them and verify
the resulting status. Adding an issue alone leaves it in `Triage`; that is not
the completion boundary for active work. Resolve field and option IDs from the
project's current metadata rather than hard-coding them.

```bash
# Add issue to project after creation
gh project item-add 92 --owner glg --url "$(gh issue view <number> --repo "$REPO" --json url -q .url)"
```

## Pull Requests

The `pr` skill owns pull-request issue links and closing-keyword syntax. When
a GLG workflow creates or updates a PR, load `pr` and follow its `Issue links`
section rather than duplicating those mechanics here.

## SQL Templates & DB Queries

If the project references SQL files, epiquery templates, or database queries, always search `~/github/glg/epiquery-templates/` for the relevant templates. This is the central repository and source of truth for database queries across all GLG projects.

## Team Members

| Name | GitHub Login |
|------|-------------|
| Mark Huggins | `mhuggins7278` |
| David Hayes | `drhayes` |
| Ronan O'Malley | `Ronanj7` |
| Eva LeBreux | `LeBeva` |
| Matt Keeble | `beldougie` |
| Raul Reynoso | `rulio` |
| Vamsi Krishna Budati | `vbudati-glg` |

To request a Copilot code review, pass `--reviewer @copilot` directly to `gh pr create`, or use `gh pr edit --add-reviewer @copilot` to add it to an existing PR. Requires gh v2.88.0 or later.

## Repo Setup

```bash
REPO=$(gh repo view --json nameWithOwner -q .nameWithOwner)
```
