# account-status

Writes which Claude account the session runs on at the end of the status line, dim like
the segments beside it, and switches it while the session runs. Loaded in every session
through `CLAUDE_CODE_PLUGIN_DIRS` in `~/.claude/settings.json` (`env` block), next to
`cache-clock`.

## The name at the start

In order:

1. `AGENTDECK_ACCOUNT`, the label the direnv library (`~/.config/direnv/lib/claude-account.sh`)
   sets beside a folder's token. The Agent Deck app shows the same label.
2. `token (no AGENTDECK_ACCOUNT label)` where `CLAUDE_CODE_OAUTH_TOKEN` is set with no label:
   the login stored on the machine would name the wrong account.
3. The email of the stored login (`oauthAccount.emailAddress` in `.claude.json`, under
   `CLAUDE_CONFIG_DIR` or `HOME`).
4. `unknown account`.

It does not use `$.session.identity()` (the built-in privacy mod denies a personal mod) or
`$.ui.status` (the engine draws that as a yellow warning row).

## Switching: `/account`

- `/account <name>` sends every model request from the next one on with the token stored
  under that name, where the direnv library keeps them (Keychain service `claude-token`,
  account `<name>`; on Linux `~/.local/state/claude-tokens/<name>`). A name with no token
  changes nothing.
- `/account default`, or the name the session started under, goes back to the credential
  the session started with.
- `/account` says which account is in use and which organization the last response named.

From the phone: an `/account …` sent from the Agent Deck app reaches a terminal's session as
a prompt, which runs no command. So the mod also registers the command as a tool of the
model, `mcp__account-status__account` (`name`: an account, `default`, or none to report), in
the prompt's tool list from the start; its description tells the model to call it only for
an `/account` message of the owner's, and it does and answers exactly what the command does.
It is a prompt: nothing makes the model call it, and in a permission mode that asks, the
call asks first.

How it works: a hook on `http.fetch` replaces the `Authorization` header of requests to
`api.anthropic.com/v1/messages…` (`hooks/switch.ts` has the rules) and reads the response's
`anthropic-organization-id`. The status line shows `name…` until a response came, `name`
once another organization than before the switch answered, and `name?` (with a toast) when
the same one did, so a switch that did not take is never shown as done.

Where it does not work: a session started with a work account's token. Claude Code loads
that organization's managed settings, and under them a person's mod is not shown the
session's model requests (seen on 2026-12-11 with a session started on `work1`: the debug log
says `cc-plugin-sec-default@builtin seated outermost: this machine has managed settings`, and
the `http.fetch` hook hears other mods' requests only). There the mod notices that a turn
ended with no response heard, takes the switch back with a toast, and refuses
`/account <name>` from then on.

## Work folders: starting on the login

So that a work folder's session can be switched, the `claude` function in `zshrc` does not
hand it the folder's token. It starts the session on this machine's stored login with
`ACCOUNT_STATUS_START=<name>` (the folder's label, in place of `CLAUDE_CODE_OAUTH_TOKEN` and
`AGENTDECK_ACCOUNT`), and the mod switches to that account as the session starts, once (a
reload does not repeat it), so every request goes to it from the first. From there
`/account default` is the stored login and `/account <name>` an account again. The stored
login's organization (`oauthAccount.organizationUuid` in `.claude.json`) is what the first
response is compared with, so a start that did not take shows `name?`.

- The organization's managed settings do not reach such a session.
- With no token stored under the name, the session stays on the stored login, with a toast.
- The mod sets `ACCOUNT_STATUS_ACTIVE=1` in the session's environment as it loads, and
  `statusline-command.sh` prints a red warning when `ACCOUNT_STATUS_START` is set without
  it: the mod did not load, and the requests go out on the stored login.
- `CLAUDE_ACCOUNT_IN_PLACE=0 claude …` starts on the token as before (no switching); so do
  `--bare` and `--safe-mode`, `hive`, and a machine with no stored login.

What a switch does not change:

- The first request after it pays for the whole context: a prompt cache does not cross
  accounts.
- Requests other than model requests (`/usage`, the login's profile) stay on the credential
  the session started with.
- The environment: `CLAUDE_CODE_OAUTH_TOKEN` and `AGENTDECK_ACCOUNT` keep their values, so a
  `claude` started from the session's shell still runs on the account the session started
  with.
- A resumed session starts on its folder's account again unless the session's state came
  back with it; the status line says which.

## The Agent Deck row

In a session the Agent Deck launcher started (`agentdeck-claude`, which names its hook script
and node as `AGENTDECK_HOOK` and `AGENTDECK_NODE`), the mod tells the daemon which account the
requests go to, by running `"$AGENTDECK_NODE" "$AGENTDECK_HOOK" account` with
`{ session_id, account, organization }` on stdin: the label at a switch, then the label with
the organization once a response named it, and again as each turn ends while switched (a
daemon that restarted lists the account the session started with). The app's row for the
mirrored session then names the account in use, and drops its cache window at the switch.
Any other session tells nobody.

```sh
claude plugin validate ~/.claude/mods/account-status
claude plugin test ~/.claude/mods/account-status
```
