# Resolve an exact target from local evidence

Use this procedure for local merge and rebase. Inspect current Git state and
relevant repository configuration first. Resolve in this order:

1. Honor the user's exact target, then an established implementation/review
   handoff target. A missing named ref is a blocker, not permission to substitute
   another branch. For merge, require an existing local branch, not a remote ref.
2. Only in an explicitly requested Workmux/tmux workflow, inspect
   `branch.<current>.workmux-base` and Workmux's configured main branch.
3. Otherwise inspect the local `worktrunk.default-branch` Git config, repository
   guidance, and the relevant remote's cached symbolic HEAD with
   `git symbolic-ref refs/remotes/<remote>/HEAD`. Use an existing local branch
   for a local default. Do not infer the integration target from the feature
   branch's same-name upstream, assume `origin/main`, fetch, or mutate config to
   manufacture a default. Conflicting or insufficient evidence means ask.

Disambiguate branch and remote names before execution. For a rebase argument
`<remote>/<branch>`, identify the configured remote and preserve the full branch
suffix; fetch that remote and verify the resulting exact remote-tracking ref.
A bare remote name is shorthand only when its symbolic HEAD can be resolved;
never append `/main`. A local target uses existing local refs without fetching.
Record the resolved full ref and SHA, and verify it names a commit before acting.
Do not run Worktrunk default-branch auto-detection merely to resolve locally: it
can query a remote and write a cache. Read the existing evidence instead.
