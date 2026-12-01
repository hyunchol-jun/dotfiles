---
name: aws-login
description: Log a machine into AWS SSO through a link the user approves on any device, through the `aws-login-link` CLI. Use when an aws, kubectl or terragrunt command fails on a missing or expired SSO token, when asked to log this machine or mini1, mini2, thinkpad or gcp1 into AWS, and in place of `aws sso login`.
---

`aws-login-link` is how AWS logins happen for this user: the user is often on their phone or attached to a remote machine, so the login is a link they tap, and the machine being logged in never opens a browser.

1. **Pick the host and profile.** The host is this machine unless the user names another (`-H mini1`, `-H mini2`, `-H thinkpad`, `-H gcp1`, or any ssh target). The profile is the one the failed command used; when the user names only an environment, use its `-superuser` profile. `aws-login-link [-H host] --list` prints the profiles.

2. **Start the login.**

   ```sh
   aws-login-link [-H host] <profile>
   ```

   Add `--open` when you run on a Mac and the user's message was typed in this terminal (a message from the phone app arrives in a `<channel>` tag: leave `--open` off for those). It opens the link in the right browser on that Mac and prints `opened <browser>`.

   `logged-in <arn>` means the session is already valid: say so and stop. Otherwise it prints `link <url>` and `code <code>`.

3. **Post the link** as one markdown link on its own line, labelled with the host and profile, followed by the code:

   ```
   [Approve AWS login: mini2 · production-superuser](<url>)
   Code: ABCD-EFGH
   ```

   **A machine with its own AWS user** (mini1) also prints `user <email>` and `chrome <url>`. The browser that opens the link decides the AWS user, and the user's default browser is signed in as themselves, so for that machine post the `chrome` URL as the link (it opens iOS Chrome, which stays signed in as that user), name the user it must be approved as, and give the `link` URL only inside a code block, for pasting into that user's browser on a computer:

   ```
   [Approve in Chrome as mkang@implentio.com: mini1 · production-superuser](<chrome url>)
   Code: ABCD-EFGH
   ```

   After `opened <browser>`, say which browser now shows the approval page and still post the link, as the fallback.

4. **Wait in the background**, then end your turn:

   ```sh
   aws-login-link [-H host] --wait <profile>
   ```

   Run it as a background command. When it exits with `logged-in <arn>`, report the identity and rerun the command that failed. Exit 3 with `wrong-user` means the link was approved as someone else and the session is already removed: say so and start again from step 2. Any other non-zero exit means the link expired unapproved: start again only if the user still wants the login.

Several logins (two machines, or dev and prod) are separate links: start them all, post the links together, wait on each.
