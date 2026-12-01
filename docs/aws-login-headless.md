# AWS login by link: logging in as the right account

`aws-login-link` (in `bin/`) runs `aws sso login` with the device-code flow
and prints a link to approve from any device. Agents use it through the
`aws-login` skill; `aws-login-headless` (in `zshrc`) is the same thing with
an fzf profile picker, for typing by hand.

```sh
aws-login-link production-superuser            # this machine
aws-login-link -H mini2 production-superuser   # another machine, over ssh
aws-login-link -H mini2 --wait production-superuser
aws-login-link -H mini1 --logout development-reader
```

**The browser that opens the link decides the account, not the machine that
ran the command.** A browser that already has an AWS session completes the
login as that user, silently.

So each device keeps two browsers, one per AWS user:

| Device  | Me (every machine but mini1) | mini1's user (mkang@implentio.com) |
| ------- | ---------------------------- | ---------------------------------- |
| Phone   | Safari (the default browser) | Chrome                             |
| MacBook | Chrome (the default browser) | Safari                             |

The script routes the link:

- **Phone:** a plain link opens Safari. For mini1 the script also prints a
  `googlechromes://` link, which opens iOS Chrome.
- **MacBook:** `--open` opens the approval page itself, in Safari for mini1
  and in the default browser otherwise. A link in the terminal always opens
  the default browser, so mini1's link is pasted into Safari when `--open`
  was not used.

mini1 is guarded: the script knows its user (keyed by the local account
name, in `bin/aws-login-link`) and removes any session approved as someone
else, exiting 3 with `wrong-user`. The other machines have no such check.

An approval tab closed by accident can be reopened while the login is
pending: the link stays valid for about ten minutes.
