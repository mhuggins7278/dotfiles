# PR Template Review

Apply this check to every PR review, independently of code findings. It checks
adherence to the applicable template, not ISO certification.

1. Identify the PR's base repository and base branch, and inspect the template
   at the current base-branch revision, not the PR head. Record the revision
   used. Follow applicable repository discovery rules when inspecting source.
   Look for GitHub's supported repository template locations: a default
   `PULL_REQUEST_TEMPLATE.md` in the root, `docs`, or `.github`, and templates
   in `PULL_REQUEST_TEMPLATE` directories in those locations. Account for an
   organization's `.github` default when no repository template applies.
   Check repository guidance and the PR body for the applicable choice when
   multiple templates exist. Do not assume a choice based solely on similarity
   if more than one remains plausible; ask or report it as unverified.
2. Compare the PR body with the applicable template itself. Require the
   template's headings, substantive instructions and checklist item wording to
   remain present, allowing response placeholders to be replaced with answers
   and checkbox states to change.
   Do not accept an equivalent rewritten or abbreviated checklist as template
   use. Allow formatting differences that preserve the text and structure.
   Where GitHub does not include template metadata or comments in the PR body,
   do not treat their absence alone as an alteration. Identify missing or
   altered content specifically and suggest restoration without discarding
   existing answers.
3. Check required responses and each checklist item against the template's
   own rules, the PR's stage, and available evidence. Flag missing descriptions,
   unexplained unchecked items, and missing pre-merge validation plans. Do not
   assume a checked box proves its assertion, nor infer that an item is not
   applicable without an explanation. For future post-deployment checks, accept
   an explicit pending explanation when the template requires one; do not
   demand or suggest checking them before verification. If a deployment has
   occurred, flag outstanding or unsupported verification as appropriate.
4. Report template problems in the top-level PR review body, with specific
   remediation. A missing, altered, or incompletely filled applicable template
   prevents approval; request changes when the submitter can fix the gap.
   If template discovery, selection, stage, or required evidence cannot be
   verified, state the exact uncertainty and do not approve on that basis.
   If no applicable template exists, say the check is not applicable rather
   than inventing a checklist. Preserve other findings and do not conceal
   independent reasons to request changes.

Suggest draft descriptions, explanations, and validation plans only when
supported by the diff, linked work, or observed evidence; label proposals and
unknowns. The review is read-only: do not edit the PR body, check boxes, or
attest to tests, security, deployment, or production verification that the
reviewer has not actually confirmed.

Post-deployment verification needs a separate follow-up after deployment.
Identify pending checks and a responsible owner or follow-up mechanism when
known; if none is established, call out that gap. This review does not create
reminders or guarantee later completion.
