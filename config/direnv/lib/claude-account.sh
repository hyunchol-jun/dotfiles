# Claude Code account per folder. direnv loads this before every .envrc.
#
# Sessions started under ~/Implentio sign in with a work account's `claude setup-token`
# token; everywhere else Claude Code uses its stored login. ~/.claude/work-account holds
# the name of the work account in use, and the token is kept under that name:
#   macOS: security add-generic-password -s claude-token -a <name> -w
#   Linux: ~/.local/state/claude-tokens/<name>  (mode 600)
# Switch accounts with: echo <name> > ~/.claude/work-account

claude_account_token() {
  if command -v security >/dev/null 2>&1; then
    security find-generic-password -s claude-token -a "$1" -w 2>/dev/null
  else
    cat "$HOME/.local/state/claude-tokens/$1" 2>/dev/null
  fi
}

case "$PWD/" in
  "$HOME/Implentio/"*)
    watch_file "$HOME/.claude/work-account"
    if [ -r "$HOME/.claude/work-account" ]; then
      _claude_account=$(tr -d '[:space:]' < "$HOME/.claude/work-account")
      _claude_token=$(claude_account_token "$_claude_account")
      if [ -n "$_claude_token" ]; then
        export CLAUDE_CODE_OAUTH_TOKEN="$_claude_token"
        # The label Agent Deck shows on the session's row in place of the node's account.
        export AGENTDECK_ACCOUNT="$_claude_account"
      else
        log_error "claude-account: no token stored for '$_claude_account'; using the default login"
      fi
      unset _claude_account _claude_token
    fi
    ;;
esac
