# account-status

Writes which Claude account the session is signed in with at the end of the status line,
dim like the segments beside it. Loaded in every session through `CLAUDE_CODE_PLUGIN_DIRS`
in `~/.claude/settings.json` (`env` block), next to `cache-clock`.

The name is, in order:

1. `AGENTDECK_ACCOUNT`, the label the direnv library (`~/.config/direnv/lib/claude-account.sh`)
   sets beside a folder's token. The Agent Deck app shows the same label.
2. `token (no AGENTDECK_ACCOUNT label)` where `CLAUDE_CODE_OAUTH_TOKEN` is set with no label:
   the login stored on the machine would name the wrong account.
3. The email of the stored login (`oauthAccount.emailAddress` in `.claude.json`, under
   `CLAUDE_CONFIG_DIR` or `HOME`).
4. `unknown account`.

It does not use `$.session.identity()` (the built-in privacy mod denies a personal mod) or
`$.ui.status` (the engine draws that as a yellow warning row).

```sh
claude plugin validate ~/.claude/mods/account-status
claude plugin test ~/.claude/mods/account-status
```
