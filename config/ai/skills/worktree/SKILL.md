---
name: worktree
description: Dispatch independent implementation tasks into Rex tabs backed by Worktrunk worktrees. Use when the user asks to fan out ticket or epic work; use Workmux when tmux is requested.
disable-model-invocation: true
---

Load [rex-worktrunk](../rex-worktrunk/SKILL.md) for Rex-based worktree dispatch.
Use [workmux](../workmux/SKILL.md) only when the user requests tmux/Workmux.
End after reporting launched lanes unless monitoring was requested.
