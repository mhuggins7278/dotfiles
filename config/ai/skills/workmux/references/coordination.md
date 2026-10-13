# Coordinate a Requested Parallel Run

Coordinate in the main session; no named coordinator agent is required. Track
every launched handle until reviewed and handed off or explicitly removed.
Workers own implementation; the coordinator inspects evidence and returns
bounded corrections rather than concurrently editing their files.

## Monitor and follow up

1. Confirm launched lanes are running and keep a compact record of tasks, handles,
   dependencies, revisions, checks, and blockers.
2. Consult local help for `status`, `wait`, `capture`, and `send`. Wait for any
   active lane to become idle or need input, then inspect the full tracked set.
3. Review diffs and observed checks, not just an agent's success report. Process
   `done` is idle, not verified completion. Send concrete failed evidence back
   to the original worker; reuse its session for corrections when possible.
4. Keep completed handles out of later waits. If a user message interrupts a
   wait, handle it, inspect the tracked set, then resume monitoring. Canceling
   the wait does not stop the lanes.
5. Combine only task-owned uncommitted changes, verify the combined behavior,
   and hand off through `workon`'s staged-review boundary. If integration cannot
   safely be done without worker commits, report the blocker; do not bypass review.

Use `project:handle` for cross-project agent commands when names collide;
lifecycle commands remain scoped to the target repository. Publication and
removal are separate requested actions. Preserve lanes with dirty work or
diagnostic evidence until the user authorizes their removal.
