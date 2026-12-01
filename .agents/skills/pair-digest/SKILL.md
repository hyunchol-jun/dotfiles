---
name: pair-digest
description: Status digest of the work Joseph and Mike share - Monday tickets first, GitHub PRs for work with no ticket - printed here or posted to their private Slack channel. Use when asked for the pair digest, "what's our status", what is ready to ship, merged or not in prod for the two of them, or to post the daily update.
---

`pair_digest.py` (next to this file) builds the digest. It only reads Monday and GitHub.

```sh
python3 ~/.claude/skills/pair-digest/pair_digest.py          # print only
python3 ~/.claude/skills/pair-digest/pair_digest.py --post   # print, then post to Slack
```

Print by default. Use `--post` only when the user asks for the digest to be posted in that message: the channel also has Mike in it.

## How it decides

- **Layout:** one block per person (Michael, then Joseph). A ticket goes in each owner's block. A ticket with no Owner on Monday goes in the block of whoever wrote its PRs, marked "Monday: no owner".
- **Unit of work:** a ticket on the Product Roadmap board whose Owner is Joseph Jun or Michael Kang. A PR that links to no ticket is listed under NO TICKET in its author's block.
- **PR to ticket link:** a Monday item URL or a `Monday: <item id>` line in the PR body; failing that, the ticket's code (`DEP-08`, `DSP-C13`) in the PR title or branch name. A code shared by two tickets links nothing.
- **Section:** the least advanced PR wins (draft, then open, then merged). A ticket with no PR is placed by its Monday status. A ticket whose PRs are all in prod is left out.
- **Done today:** the board's activity log shows the ticket's status set to Dev Done or In Production since local midnight. It is listed under DONE TODAY, whatever its PRs.
- **In prod:** the PR's merge commit is contained in the production API version pin on `origin/main`. This is wrong for app-v3-only PRs, which ship through Netlify: say so when the user asks whether a UI change is live.
- **Warning mark:** the Monday status contradicts the PRs (a draft PR on a "Dev Ready" ticket, an open PR on a "Dev Done" ticket).
- **Hidden:** `HIDE_NOT_STARTED` lists the people whose NOT STARTED (Dev Ready) section is left out. It is Michael for now.

## Before showing a draft

The digest sees only Monday and GitHub. Check these two gaps and offer the fixes; never make a write without the user's go in that turn:

- **NO TICKET items:** a ticket created for ad-hoc work often has no code in its name and no Owner ("Needs Eng Owner"), so nothing links. Search the board for an unowned ticket that matches the PR's title. If one fits, offer to add `Monday: <item id>` to the PR body and set Owner + Dev In Progress on the ticket.
- **Work with no PR yet:** Mike's agents run on mini1 and often work locally before they open a PR (`tmux list-panes -a` and `git worktree list` there; the running `claude` command line names the task). If a session is building a ticket that the digest shows as not started or leaves out, offer to set Owner + Dev In Progress. It then shows as "Dev In Progress, no PR".

Make any write for Mike from mini1 under his accounts (his `gh`, and the Monday token in mini1's `~/implentio/stack/main/.env`), never from this machine. See the mini1-access memory for SSH.

## Needs

- `MONDAYCOM_API_TOKEN` in the environment or `~/Implentio/stack/main/.env`.
- `PAIR_DIGEST_SLACK_WEBHOOK_URL` in `~/.env` (for `--post`). Never print it.
- `gh` logged in with read access to `implentio/stack`, and a checkout at `~/Implentio/stack/main` (override with `PAIR_DIGEST_REPO_DIR`).

The people, board id, column ids and status names are constants at the top of the script.
