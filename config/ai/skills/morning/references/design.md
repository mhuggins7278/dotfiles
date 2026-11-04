# Morning page design

Load when rendering the HTML brief, not merely creating its recurring schedule.
Preserve the warm, hand-sketched visual anchor and quiet editorial hierarchy.

## Structure and palette

- Two full-bleed bands, content max-width 860px, generous padding. Top: date,
  headline, terrain drawing, three acts. Bottom: Needs attention, Resolved, then
  requested sections. No cards, badges, decorative footer, or process timestamp.
- Top wash `#F9F9F7`, bottom background `#FCFCFB`; hard boundary `#E1E1DF`, no
  rounded container or card border.
- Ink `#2E2C27`, body/soft ink `#6B6A63`, numerals/optional dots `#B4B3A8`,
  hairline `#E4E3DC`, clay accent `#C6613F` (hover `#AE5133`).
- Headline only: Fraunces 600, about 40px, 30px below 640px; fallback
  `Georgia, serif` or a suitable system serif for non-Latin scripts. Everything
  else: `-apple-system, "Segoe UI", sans-serif`, no italics.

## Optional original font

Use a local `assets/fonts/fraunces-latin-600-normal.woff2` beside the managed
skill if present. Otherwise discover matching assets under
`~/.claude/skills/synced/*/morning/assets/fonts/` without assuming a bundle ID.
If there is a unique readable font, embed it as a base64 `@font-face` data URI.
If absent or ambiguous, use the system serif; no font download is necessary.
Keep its accompanying `Fraunces-OFL.txt` if distributing the font asset itself.
Never edit the synced asset or require a CDN for the page to open correctly.

## Visual anchor

- A small soft-ink date line above a one-line serif headline. Name either what
  makes today distinct or its overall shape, not both. Write from the actual
  day, not a canned motivational sentence.
- One SVG around 840×170, one continuous terrain stroke edge to edge. Elevation
  represents calendar load: an open day is still water, not invented mountains.
  Without calendar data, use a neutral sketch labeled as unavailable rather
  than implying an open day.
- Meeting dots sit on the line, radius 6–13 by weight, filled ink. Optional or
  unanswered invitations are grey and weightless. Real overlaps are two hollow
  intersecting circles with background fill.
- At most one supporting motif per act: sun for creative space, dawn for an
  early start, crescent for late finish, birds for breathing room, flag for a
  deadline, a distant ridge for a heavy day. Use only data-earned motifs.
  Ration clay to one drawing accent when no action buttons are present.
- Three left-aligned act columns under the drawing, separated by faint
  hairlines. Each has a bold time range and one specific calendar observation;
  do not restate a list item. Use unambiguous AM/PM on ranges crossing noon.
  Under 640px, stack acts in order and make dividers horizontal; keep the
  drawing responsive and unclipped.

## Important things

Both lists share system-sans headings, faint numbered items, bold short titles
(at most ten words), and a single factual sentence per item. Put the source
link on its natural prose phrase ("in the planning thread", "on your calendar")
with an underlined soft-ink style; use plain text when no source URL is returned.
Do not duplicate the same URL on both title and source phrase.

Only explicitly requested action buttons use clay fill/border, 8px radius,
9px 16px padding, system-sans 500 13px, off-white text, no icon. Labels are
imperative and at most five words. Do not invent a host-specific launch URL.
Requested sections follow Resolved, in order, using the same heading style;
empty sections disappear entirely.
