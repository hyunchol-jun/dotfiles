# Claude Code account per folder. direnv loads this before every .envrc.
#
# Sessions started under ~/Implentio sign in with a work account's `claude setup-token`
# token; everywhere else Claude Code uses its stored login. ~/.claude/work-account holds
# the name of the work account in use, and the token is kept under that name:
#   macOS: security add-generic-password -s claude-token -a <name> -w
#   Linux: ~/.local/state/claude-tokens/<name>  (mode 600)
# Switch accounts with: echo <name> > ~/.claude/work-account
#
# One folder may use another account than the rest: a file `.claude-account` holding a
# name, beside the folder's .envrc or in a folder above it (the nearest wins), is used in
# place of ~/.claude/work-account. The name `default` means no work token, so the machine's
# usual login (in the Agent Deck daemon, the node's account):
#   echo default > .claude-account     rm .claude-account
# direnv runs this in the folder of the nearest .envrc, so a file below that folder is not
# seen. The file is in the global git ignore. For one terminal session without a file:
# `claude-as <name> <command>` or `personal <command>` (zshrc).

claude_account_token() {
  if command -v security >/dev/null 2>&1; then
    security find-generic-password -s claude-token -a "$1" -w 2>/dev/null
  else
    cat "$HOME/.local/state/claude-tokens/$1" 2>/dev/null
  fi
}

# Sets _claude_file to the file that names this folder's account: the nearest
# .claude-account from here up to ~/Implentio, else ~/.claude/work-account. Every place
# looked at is watched, so adding or removing a file takes effect at the next prompt.
claude_account_file() {
  local dir=$PWD
  while :; do
    _claude_file=$dir/.claude-account
    watch_file "$_claude_file"
    [ -r "$_claude_file" ] && return
    [ "$dir" = "$HOME/Implentio" ] && break
    dir=${dir%/*}
  done
  _claude_file=$HOME/.claude/work-account
  watch_file "$_claude_file"
}

case "$PWD/" in
  "$HOME/Implentio/"*)
    claude_account_file
    if [ -r "$_claude_file" ]; then
      _claude_account=$(tr -d '[:space:]' < "$_claude_file")
      if [ "$_claude_account" != default ]; then
        _claude_token=$(claude_account_token "$_claude_account")
        if [ -n "$_claude_token" ]; then
          export CLAUDE_CODE_OAUTH_TOKEN="$_claude_token"
          # The label Agent Deck shows on the session's row in place of the node's account.
          export AGENTDECK_ACCOUNT="$_claude_account"
        else
          log_error "claude-account: no token stored for '$_claude_account' ($_claude_file); using the default login"
        fi
      fi
    fi
    unset _claude_file _claude_account _claude_token
    ;;
esac
