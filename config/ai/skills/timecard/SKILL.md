---
name: timecard
description: Compile a weekly timecard from recorded work for manual Workday entry. Use for timecard preparation; estimate hours only when the user requests estimates, clearly labeled for review. Never submit to Workday.
---

# Timecard reference

Prepare a source-backed table the user can review and enter manually. This
skill does not submit time to Workday, even if a submission tool is available.
Do not edit source notes or change recorded hours to make a table balance.

## Scope and sources

1. Honor the requested dates; otherwise use `date` to determine the current
   Monday–Friday week (on weekends, the week just ended). Show the date range.
   Do not infer holidays, leave, or shortened days from missing notes.
2. Locate the notes vault and read its guidance before reading the relevant
   daily notes. Missing notes are coverage gaps, not zero-hour days.
3. Use Activity and attended Meetings as evidence of work performed. Tasks,
   Waiting On, I Owe, and planning notes do not prove work occurred. Scheduled
   meetings alone do not prove attendance. Deduplicate a meeting or work item
   mentioned in multiple sections, and flag overlapping time intervals.
4. Group actual activity into a small number of meaningful project/work-type
   buckets. Use user-specified buckets when supplied; do not manufacture a
   management bucket or force a fixed number of groups.

## Recorded time versus estimates

- **Recorded** means a duration or start/end interval explicitly documented for
  work performed, including a duration directly reported by the user. Preserve
  its precision and source; do not turn a merge, email, or meeting title into a
  measured duration.
- **Unknown** means work is documented but its duration is not. List the work
  and its source as unquantified. Ask for durations when needed; do not silently
  estimate them.
- **Estimated** time is allowed only when the user requests estimates. Mark
  each estimated value visibly, describe its basis/assumptions, and keep it
  separate from recorded time. A count of PRs or messages is not a time log.
  Use ranges when evidence does not support a point estimate. The user must
  review estimates before using them; never relabel an estimate as recorded.

Never manufacture an eight-hour day, add filler for gaps/overhead, or distribute
unrecorded time merely to reach a target. A user-specified expected total can
be shown as a comparison, not evidence of hours worked. Do not round recorded
minutes to half-hours unless requested; label any requested rounding.

## Output and check

Briefly name the buckets, then show a Markdown table with buckets as rows,
dated workdays as columns, daily totals, bucket totals, and a grand total.
Label the table **Recorded hours** and the totals **Recorded subtotal** when
coverage is incomplete. Use `0` only for known zero and `?` for unknown/missing
coverage; do not silently count unknowns as zero. Explain cells with known
partial durations and unquantified work.

Do not fill other bucket/day cells with zero just because the notes mention no
activity there. Use `?` or a clearly explained unrecorded marker. Label each
daily total as a recorded subtotal, not the full day's hours, unless complete
coverage was explicitly established. A 45-minute meeting establishes 0.75
recorded hours, not a fully accounted-for workday.

If estimates were requested, add a separate **Estimated hours — review before
entry** table with every estimate labeled and its assumptions nearby. If a
combined total is useful, label it **Recorded + estimated**, never recorded.
Keep unresolved intervals out of additive totals until overlap is resolved.

Check arithmetic and double counting against the source durations. Finish with
the unquantified work, source gaps, and any estimate/rounding assumptions the
user needs to review. Return a reference only; no Workday submission occurred.
