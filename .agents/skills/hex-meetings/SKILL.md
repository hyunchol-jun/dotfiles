---
name: hex-meetings
description: The user's meeting transcripts, recorded by Hex and stored as Markdown files on their MacBook. Use when the user refers to a meeting, call or conversation they had ("the meeting this morning", "what did we decide with X", "look at the transcript") in place of asking them to paste it.
---

Hex writes one Markdown file per meeting to `~/Documents/Hex Meetings/`, named `YYYY-MM-DD HHMM <title>.md`. The date and time are the meeting's start in the user's local time (KST).

1. **Find the meeting.** List the folder and pick by date and time first: "this morning", "yesterday's call" and "the last meeting" resolve from the filename alone. The title is machine-written and often names a side remark instead of the subject, so when the user identifies a meeting by topic, person or product, `grep -il` the file contents for it and treat the title as a hint only. Done when one file matches, or a set the user clearly means ("this week's meetings"). When several files fit and the request needs exactly one, list the candidates with date, time and duration and ask which.

2. **Read the whole transcript.** Work from the `## Transcript` section. The `## Summary` above it is a few generic sentences from an on-device model: use it to confirm you have the right meeting, never as the source for what was said or decided.

3. **Say which meeting you used**, by date, time and title, in your first sentence about it, so a wrong pick is caught at once.

## Reading a transcript

- `**You**` is the user. The other speakers' labels depend on when and where the meeting was recorded:
  - `**Them**`: everyone else merged into one label. Every meeting before 2026-12-16 reads this way, and so does a later one where Hex heard a single remote voice. Tell the speakers apart from the content, and say so when who said something matters and the text leaves it open.
  - `**Speaker 1**`, `**Speaker 2**`, …: remote voices that Hex separated by sound, in Roam and Google Meet calls. For a Roam call, first check `roam-meetings`: when Roam's recorder was in the meeting, its transcript names every speaker. The numbers hold within one meeting only: Speaker 1 in one file is not Speaker 1 in another. Work out who each number is from the content (someone addressed by name, a role, a topic they own) and name them in your answer, saying it is an inference. The split is by voice and can be wrong: a person may be divided across two numbers, or two people merged into one.
  - A person's name: Slack huddles only, where Hex reads the name from the call.
- Hex starts recording on its own when a call begins in Roam, Google Meet or Slack, so a file may be a short accidental call or a call the user does not remember as a "meeting". Its absence for a call on one of those apps means something went wrong, not that the user chose not to record.
- The text is raw speech recognition. Names, product names and jargon are often misheard: read an odd word as the likeliest term in context (the project's own vocabulary, the people the user works with), and quote the transcript's wording when a decision hangs on it.
- Turns overlap and interleave mid-sentence, since both sides are transcribed separately. Read a few turns around a line before drawing a conclusion from it.

## Folder missing

The folder exists only on the Mac where Hex runs. On any other machine, say the transcripts are not here and ask the user to paste the one they mean.
