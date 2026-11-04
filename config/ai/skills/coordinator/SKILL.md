---
name: coordinator
description: Coordinate implementation of a native GitHub issue tree across repositories using stronger coding workers. Use for parent issue or epic implementation.
disable-model-invocation: true
---

# One Coordinating Session Per Outcome

For parent issues or any implementation running under a conductor profile, own
discovery, planning, dependency management, integration, verification, and the
final handoff in one main session; use [workon](../workon/SKILL.md) for delivery.
The fast conductor coordinates; stronger workers execute. Ordinary leaf workon
tasks outside this workflow remain direct implementation.

## Worker and reviewer selection

In OpenCode, use the `ticket-worker` coding profile and the `reporter` profile
for a stronger read-only review explicitly assigned the
[code-review](../code-review/SKILL.md) workflow. Agent profiles own model and
reasoning selection; shared skills do not pin provider/model IDs. In Claude or
Codex, use an available native coding subagent or read-only reviewer with
equivalent stronger capability, scope, and boundaries; these OpenCode profile
names are not cross-harness requirements. If the needed capability is unavailable,
report that limitation and the blocked work rather than silently falling back
to conductor coding or technical self-review.

## Discover the authorized scope

For an issue tree, resolve it recursively through GitHub's native `subIssues`
connection, including pagination and cross-repository children. Use fully
qualified `owner/repo#number` identities. The requested root and its native
descendants define the scope; body links and mentions are context, not additional
authorization. If discovery is incomplete, report the exact gap before starting
new implementation or dispatch.

Record each issue's state, acceptance criteria, dependencies, existing PRs, and
whether the root itself needs implementation. Skip satisfied work unless
evidence shows authorized work remains. For each participating repository,
inspect its guidance, relevant OpenCode configuration, Git state, intended merge
target, and existing implementation lanes before dispatching edits there.
Preserve dirty or unmatched work.
Reading an external path does not automatically activate that repository's
instructions or tool configuration.

## Implement and delegate by task

Delegate all project-file changes, including code, tests, documentation, and
integration or review fixes. There is no tiny-change exception: give a small or
tightly coupled slice to one worker rather than editing it in the conductor.

Group tightly coupled files or issues under one worker with a single ownership
boundary, even across repositories. Dispatch independent investigations or
implementation slices in parallel when interfaces are settled and shared-runtime
constraints permit. Do not mechanically create one worker per issue or
repository. Read-only audits and documentation-only tasks do not replace
delegation of coding when code remains in scope.

Before dispatch, tell the user the work split, owners, dependencies, and checks.
Each assignment includes its issue identities, acceptance criteria, absolute
paths for every repository, owned files, interfaces, dependencies, focused
checks, and the no-commit/no-publication boundary. Workers implement their bounded
assignment without recursively invoking workon or dispatching more workers.
Continue each worker through its returned child session ID rather than starting
duplicates.

Subagent contexts do not isolate files or Git state. Serialize overlapping edits
or use Worktrunk worktrees when branch/filesystem isolation is needed. Keep one
owner of shared-runtime operations; worktrees do not isolate ports, databases,
or services. A native subagent does not need a Rex tab.

Use separate top-level sessions when independent human interaction, a substantial
independent task, or repository-specific configuration warrants them. Load
[rex-worktrunk](../rex-worktrunk/SKILL.md) only for those terminal lanes, or
[workmux](../workmux/SKILL.md) when tmux/Workmux is requested. Reconcile existing
sessions and worktrees before creating any; use exact session IDs for follow-up.

## Verify and hand off

Keep a compact record of every in-scope issue, its worker owner,
repository paths/branches, any worker session IDs, checks, and blockers. After an
interruption, reconcile that record with actual diffs and session/worktree state
before resuming. A worker's idle state or report is not verified completion.

Assign substantive technical review of the combined task-owned diff to a
stronger read-only reviewer, including relevant callers, tests, and specification.
The conductor checks scope, review coverage, evidence, and acceptance gaps; its
own diff inspection does not replace that review. Return concrete findings to
coding workers, rerun affected checks, and obtain renewed review of material
changes. Keep reviewer assignments read-only and without publication authority.

Run cross-repository acceptance checks against the participating revisions when
needed. If acceptance depends on an unavailable package or release, record that
criterion as blocked; do not release or deploy to unblock it without separate
authorization. Continue independent work while preserving the verification gap.

Follow workon's staged, uncommitted handoff separately in each repository and
report the combined acceptance result. Classify every issue as review-ready,
blocked, or already satisfied, with exact paths/branches, optional worker handles,
and any dependency preventing acceptance. Do not commit, publish, merge, mutate
issues, release, or deploy.
