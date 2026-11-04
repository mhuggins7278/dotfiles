# Connected meeting sources

Load only after an explicit user request to process connected meeting content.
These are connector-specific recipes, not guaranteed tool names: inspect the
available tools and their schemas before calling them.

## Zoom

- Hosted meetings: a recordings-list operation for the requested date range.
- Attended meetings/AI notes: a meeting search that includes personal Zoom notes
  (often `include_zoom_my_notes: true`). A requested backlog may need both paths;
  merge duplicate meeting identities before fetching content.
- Preserve the raw meeting UUID, returned passcode, transcript availability,
  and any Zoom Hub document URL. Do not expose passcodes in the resulting note.

Prefer a transcript-specific resource operation (often
`get_recording_resource`, `resourceType: "transcript"`) over a full meeting-assets
blob when only a transcript is needed. Follow the current tool's encoding
contract: some require a double-URL-encoded UUID (`+` → `%252B`, `=` → `%253D`,
`/` → `%252F`) and single-encoded passcode; others encode internally. Do not
blindly double-encode already encoded IDs.

For AI notes without a raw transcript, inspect the returned notes markdown
(often `my_notes.content_markdown`) or the Hub file-content operation for the
returned document ID. Empty content is missing evidence, not an empty meeting.
If Hub credentials fail, report the authentication gap without bypassing it;
an independently available raw transcript may still serve the requested task.

If a tool saves content to a file, use the returned path with an available read
tool. Do not assume the shell and connector share a filesystem. Limit reads or
parse saved JSON as needed instead of flooding context with an asset blob.

## Teams and manual sources

Search available Teams meeting/chat content by the requested topic, attendees,
and date range. A surrounding chat thread is not a transcript: name that source
and its limits. Use a user-provided transcript or manual summary directly when
no connected source is available. Do not search unrelated meetings to fill gaps.
