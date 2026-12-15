---
name: hex-meetings
description: The user's meeting transcripts, recorded by Hex and stored as Markdown files on their MacBook. Use when the user refers to a meeting, call or conversation they had ("the meeting this morning", "what did we decide with X", "look at the transcript") in place of asking them to paste it.
---

Hex writes one Markdown file per meeting to `~/Documents/Hex Meetings/`, named `YYYY-MM-DD HHMM <title>.md`. The date and time are the meeting's start in the user's local time (KST).

1. **Find the meeting.** List the folder and pick by date and time first: "this morning", "yesterday's call" and "the last meeting" resolve from the filename alone. The title is machine-written and often names a side remark instead of the subject, so when the user identifies a meeting by topic, person or product, `grep -il` the file contents for it and treat the title as a hint only. Done when one file matches, or a set the user clearly means ("this week's meetings"). When several files fit and the request needs exactly one, list the candidates with date, time and duration and ask which.

2. **Read the whole transcript.** Work from the `## Transcript` section. The `## Summary` above it is a few generic sentences from an on-device model: use it to confirm you have the right meeting, never as the source for what was said or decided.

3. **Say which meeting you used**, by date, time and title, in your first sentence about it, so a wrong pick is caught at once.

## Reading a transcript

- `**You**` is the user. `**Them**` is everyone else on the call merged into one label: tell the other speakers apart from the content, and say so when who said something matters and the text leaves it open.
- The text is raw speech recognition. Names, product names and jargon are often misheard: read an odd word as the likeliest term in context (the project's own vocabulary, the people the user works with), and quote the transcript's wording when a decision hangs on it.
- Turns overlap and interleave mid-sentence, since both sides are transcribed separately. Read a few turns around a line before drawing a conclusion from it.

## Folder missing

The folder exists only on the Mac where Hex runs. On any other machine, say the transcripts are not here and ask the user to paste the one they mean.
