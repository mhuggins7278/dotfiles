# Engineering Workflow

Optional execution guidance, not a required phase sequence. Universal safety
and routing live in the loaded global `AGENTS.md`; shared policy source is
[global-policy.md](../global-policy.md).

1. Inspect the request and relevant current state.
2. Implement or investigate directly; state consequential assumptions.
3. Verify at existing public seams, proportionally to regression risk.
4. Inspect the result and fix failures caused by the work. Treat newly surfaced
   failures as related until evidence shows otherwise; retry only when the
   conditions change.
5. Report the outcome, observed checks, and meaningful gaps or exact blockers.

Planning, research, prototypes, delegation, and separate artifacts are optional.
Use them when they improve the result, not to satisfy a ritual. When tests help,
prefer vertical behavior slices over speculative abstractions or bulk tests.

Issue/spec/epic delivery uses [workon](../skills/workon/SKILL.md): implement,
check, stage, and stop for human review. [commit](../skills/commit/SKILL.md)
and [pr](../skills/pr/SKILL.md) are separate requested actions. Native subagents
can handle useful bounded work without terminal lanes. For independent terminal
lanes, use [rex-worktrunk](../skills/rex-worktrunk/SKILL.md); use
[workmux](../skills/workmux/SKILL.md) only when tmux/Workmux is requested.
