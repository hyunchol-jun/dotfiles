---
name: roam-meetings
description: The user's Roam meetings recorded by Roam's own recorder (Magic Minutes), read through Roam's API with named speakers. Use when the user refers to a Roam meeting, a Magic Minutes summary or a "Meeting Summary" email from roam@ro.am, and alongside hex-meetings when a meeting they mean was a Roam call.
---

`roam.py` beside this file calls Roam's API with the user's personal token (`ROAM_API_TOKEN` in `~/.env`; the script reads it, so leave it out of commands and output). It sees the meetings the user attended or that were shared with them. Run it as `python3 -I <this folder>/roam.py`; `--help` lists the options.

1. **Find the meeting.** `roam.py list --days 7` prints id, start in KST, participant count, host and title, newest first. Narrow with `--after`/`--before` (KST days, inclusive) and `--grep <title words>`. Titles are the meeting room or calendar name ("implentio os/ ops force standups" recurs daily), so pick by date and time first. When the user identifies a meeting by topic or person, add `--summary` and match on the summary and chapters. Done when one meeting matches, or a set the user clearly means; when several fit and the request needs exactly one, list them with date, time and host and ask which.
2. **Read the whole transcript.** `roam.py transcript <id> > <scratchpad>/<date>-<slug>.vtt`, then read the file. Each cue carries the speaker's real name (`<v Youssef Zayed>`). Use `list --summary` for Magic Minutes (summary, chapters with minute offsets, action items with suggested assignee) when the user asks for the summary or action items; for what someone said or decided, the transcript is the source.
3. **Say which meeting you used**, by KST date, time and title, in your first sentence about it.

## Reading Roam data

- **Dates are a day apart.** Roam's emails and summaries date a meeting in US time ("Dec 16th"); the script prints KST, often the next day (a "Dec 16th" standup started 2026-12-17 04:00 KST). Match the user's "yesterday" against KST, and an email's date against the US day.
- The `ro.am/share/...` link in a summary email maps to no API id: find the meeting by title and date.
- The transcript is speech recognition: read an odd word as the likeliest project term or name, and quote its wording when a decision hangs on it.
- `transcript_pending` means Roam is still processing (retry in a few minutes); `transcript_unavailable` means the meeting was never transcribed, so check `hex-meetings` for a Hex recording of the same call.

## Token missing or refused

If the script reports no token or HTTP 401, the token is gone or revoked. The user creates a new Personal Access Token in the Roam Mac app (Settings > Developer, scope `meetings:read`), copies it, and the agent writes the clipboard into `~/.env` as `ROAM_API_TOKEN` without printing it, then clears the clipboard. The Roam web app forces a profile-badge onboarding the user declined, so the token comes from the desktop app.
