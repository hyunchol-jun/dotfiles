MACHINE_NAME=$(hostname)

# mini1 (8GB): cap node heaps + test parallelism (2026-08-06 watchdog panic)
if [[ $MACHINE_NAME == mini1* ]]; then
    export NODE_OPTIONS="--max-old-space-size=4096"
    export VITEST_MAX_THREADS=2
    export VITEST_MAX_FORKS=2
fi

# If you come from bash you might have to change your $PATH.
# export PATH=$HOME/bin:/usr/local/bin:$PATH
export PATH=~/bin:~/.local/bin:$PATH
export PATH="/opt/homebrew/opt/postgresql@16/bin:$PATH"

# Prompt
autoload -Uz vcs_info
precmd() { vcs_info }
zstyle ':vcs_info:git:*' check-for-changes true
zstyle ':vcs_info:git:*' unstagedstr '*'
zstyle ':vcs_info:git:*' stagedstr '+'
zstyle ':vcs_info:git:*' formats ' %F{yellow}%b%u%c%f'
setopt PROMPT_SUBST
PROMPT='%F{blue}%~%f${vcs_info_msg_0_} %F{magenta}❯%f '

command -v zoxide >/dev/null && eval "$(zoxide init zsh)"

# Vim functionality enabled
bindkey -v

# Aliases
alias ll="ls -lah"
alias gs="git status"
alias gdt="git difftool --tool=vimdiff -y"
alias mv="mv -i"
alias "gll"="git log --graph --pretty=oneline --abbrev-commit"
cherry-now() { git cherry-pick "$1" && git commit --amend --no-edit --date=now; }
alias python=python3
alias pip=pip3
alias v="nvim"
alias y="yazi"
alias cc="claude --dangerously-skip-permissions"
alias ccc="claude --dangerously-skip-permissions --chrome"  # UI testing: Claude in Chrome extension on
alias ccfh="claude --dangerously-skip-permissions --model fable --effort high"
alias ccfm="claude --dangerously-skip-permissions --model fable --effort medium"
alias ccox="claude --dangerously-skip-permissions --model opus --effort xhigh"
alias ccom="claude --dangerously-skip-permissions --model opus --effort medium"
alias cx="codex --yolo"

# Run one command on another Claude account than the folder's (direnv signs work folders in
# with the work account: config/direnv/lib/claude-account.sh):
#   claude-as work1 cc --continue     claude-as default ccfh     personal ccfh
# The name is one a token is stored under, as the direnv library keeps them; `default` is
# this machine's usual login. Token and label go together, so the status line and the Agent
# Deck app name the account the session really runs on. A running session started through
# `claude` below is switched in place with /account. For a folder's every session:
# echo <name> > .claude-account
claude-as() {
  if (( $# < 2 )); then
    print -u2 "usage: claude-as <account|default> <command> [arguments]"
    return 2
  fi
  local name=$1 token
  shift
  if [[ $name == default ]]; then
    ( unset CLAUDE_CODE_OAUTH_TOKEN AGENTDECK_ACCOUNT; eval "${(q)@}" )
    return
  fi
  if command -v security >/dev/null 2>&1; then
    token=$(security find-generic-password -s claude-token -a "$name" -w 2>/dev/null)
  else
    token=$(cat "$HOME/.local/state/claude-tokens/$name" 2>/dev/null)
  fi
  if [[ -z $token ]]; then
    print -u2 "claude-as: no token stored for '$name'"
    return 1
  fi
  ( export CLAUDE_CODE_OAUTH_TOKEN=$token AGENTDECK_ACCOUNT=$name; eval "${(q)@}" )
}
personal() { claude-as default "$@" }

# AWS SSO login without opening a browser: prints a link to approve on any
# device. The flow itself lives in bin/aws-login-link (agents use it through
# the aws-login skill); this adds the fzf profile picker for typing by hand.
aws-login-headless() {
    local profile="${1:-$(aws-login-link --list | fzf)}"
    if [ -z "$profile" ]; then
        echo "No profile selected"
        return 1
    fi
    local out
    out=$(aws-login-link "$profile") || return 1
    echo "$out"
    [[ "$out" == logged-in* ]] && return 0
    # The browser that opens the link decides the account: an existing AWS
    # session cookie silently completes the login as that user.
    local who; who=$(sed -n 's/^user //p' <<< "$out")
    echo ">>> Approve it in the browser signed in as ${who:-you}; any other"
    echo ">>> browser logs this machine in as whoever it has a session for."
    aws-login-link --wait "$profile"
}

alias pgstart='~/dotfiles/postgres-external-scripts/pg-toggle.sh start'
alias pgstop='~/dotfiles/postgres-external-scripts/pg-toggle.sh stop'
alias pgstatus='~/dotfiles/postgres-external-scripts/pg-toggle.sh status'

alias dbls='rclone ls dropbox-implentio:/'
alias dbcat='rclone cat'
alias dbcp='rclone copy'
alias dbmount='mkdir -p ~/Dropbox && rclone serve nfs dropbox-implentio:/ --read-only --vfs-cache-mode full --addr :2049 &; sleep 1 && mount_nfs -o port=2049,mountport=2049,tcp,vers=3 localhost:/ ~/Dropbox'
alias dbumount='umount ~/Dropbox && kill $(lsof -ti :2049) 2>/dev/null'

alias dbt-r='~/dotfiles/scripts/implentio-custom-db-tunnel.sh -l 9001 -d app -h localhost -r Reader'
alias dbt-rw='~/dotfiles/scripts/implentio-custom-db-tunnel.sh -l 9001 -d app -h localhost -r Superuser'

alias portfolio-tui='uv run --project ~/projects/portfolio-tui portfolio-tui'

# YouTube without the YouTube site, so there is no feed, sidebar or autoplay.
#   yt [url]      play in mpv
#   yt -d [url]   download to ~/Movies/youtube (a playlist gets its own folder)
# With no url, it uses the one on the clipboard.
yt() {
  local download=0 url dir ytdlp
  [[ "$1" == "-d" ]] && { download=1; shift; }
  url="${1:-$(pbpaste 2>/dev/null || wl-paste 2>/dev/null)}"
  if [[ "$url" != http* ]]; then
    echo "yt: no link given or on the clipboard. usage: yt [-d] [url]" >&2
    return 1
  fi
  # Prefer the Homebrew yt-dlp: an older copy elsewhere on PATH breaks whenever
  # YouTube changes, and `brew upgrade` only fixes this one.
  ytdlp="${BREW_PREFIX:+$BREW_PREFIX/bin/}yt-dlp"
  [[ -x "$ytdlp" ]] || ytdlp=yt-dlp
  if (( download )); then
    [[ -d ~/Movies ]] && dir=~/Movies/youtube || dir=~/Videos/youtube
    # --retry-sleep: without a pause, all ten retries fire at once and a site
    # that is throttling (Bilibili answers HTTP 567) fails the file every time.
    "$ytdlp" -P "$dir" --retry-sleep exp=1:30 \
      -o "%(playlist_title|.)s/%(playlist_index&{:03d} - |)s%(title)s.%(ext)s" "$url"
  else
    mpv --script-opts=ytdl_hook-ytdl_path="$ytdlp" "$url"
  fi
}

# attach to a remote box's tmux over tailscale.
# mosh survives IP changes, tailscale path flips (DERP<->direct), and wifi drops,
# and resumes on its own. its UDP rides inside the tailscale tunnel, so it also works
# on networks that block UDP outright. predict=adaptive stays quiet on a fast LAN
# and turns on local echo automatically once latency climbs (i.e. when working outside).
# `-i`/IdentitiesOnly are passed explicitly rather than relying on ~/.ssh/config,
# which is untracked — keeps these working on a fresh machine.
# NETWORK_TMOUT bounds orphaned mosh-servers (each one holds a tmux client) but is set
# to a week, not a day, so a box you haven't touched in a while still resumes. when the
# server does time out the tmux session itself survives untouched.
# the minis are Macs (homebrew paths, attach to whatever session is there); pass
# $3 and a tmux command for anything else — the thinkpad is Linux and may have no
# tmux server running, so it uses `new -A` (attach, or create the session).
# extra ssh options per target. the thinkpad's host key is stored under a name
# (it is not keyed by IP), and these helpers connect by IP without ~/.ssh/config,
# so without this ssh stops to ask about an "unknown" host.
typeset -A _remote_ssh_extra=(
  [joseph@100.120.144.81]='-o HostKeyAlias=thinkpad-omarchy'
)

# extra environment for mosh-server per target. mosh-server refuses to start
# without a UTF-8 locale; the thinkpad's ssh shell has none set, and this
# machine's own locale (which mosh offers as a fallback) is not generated there.
typeset -A _remote_mosh_env=(
  [joseph@100.120.144.81]='LANG=en_US.UTF-8'
)

_remote_mosh() {  # $1 = short name (for errors), $2 = user@host, [$3 = remote bin dir, $4.. = tmux args]
  local name="$1" target="$2" bin="${3:-/opt/homebrew/bin}"
  shift 2; (( $# )) && shift
  (( $# )) || set -- attach
  mosh --ssh="ssh -o IdentitiesOnly=yes -i $HOME/.ssh/id_ed25519 -o ConnectTimeout=15 ${_remote_ssh_extra[$target]}" \
       --server="MOSH_SERVER_NETWORK_TMOUT=604800 ${_remote_mosh_env[$target]} $bin/mosh-server" \
       --predict=adaptive \
       "$target" -- "$bin/tmux" "$@" \
    || { echo "mosh to $name failed — check tailscale is connected, or try ${name}ssh" >&2; return 1; }
}

# plain-ssh fallback for attaching, when mosh is unavailable. anything else mosh
# cannot do (scp, port forwarding) lives in the *send / *fwd helpers below.
_remote_ssh() {  # $1 = user@host, [$2 = remote bin dir, $3.. = tmux args]
  local target="$1" bin="${2:-/opt/homebrew/bin}"
  shift; (( $# )) && shift
  (( $# )) || set -- attach
  ssh -t -o IdentitiesOnly=yes -i "$HOME/.ssh/id_ed25519" \
      -o ServerAliveInterval=15 -o ServerAliveCountMax=4 -o ConnectTimeout=15 \
      ${=_remote_ssh_extra[$target]} "$target" "$bin/tmux" "$@"
}

alias mini1='_remote_mosh mini1 michaelkang@100.122.37.52'
alias mini2='_remote_mosh mini2 josephjun@100.119.210.87'
alias thinkpad='_remote_mosh thinkpad joseph@100.120.144.81 /usr/bin new -A -s main'
alias mini1ssh='_remote_ssh michaelkang@100.122.37.52'
alias mini2ssh='_remote_ssh josephjun@100.119.210.87'
alias thinkpadssh='_remote_ssh joseph@100.120.144.81 /usr/bin new -A -s main'
# gcp1: the shared GCP dev box (Youssef's tailnet, shared in). ssh only, no mosh:
# his tailnet policy lets through tcp 22 and nothing else, so mosh's UDP never
# arrives. login is Tailscale SSH (no key; the -i the helper passes is ignored).
# tmux comes from the Nix profile there: the system one (3.3a) is too old for tmux.conf.
alias gcp1='_remote_ssh jjun@100.66.221.18 /home/jjun/.nix-profile/bin new -A -s main'

# Codex TUI attached to the local codex app-server (computer use works there,
# unlike a plain `codex` session). Run ON a mini, inside its tmux; the server
# is kept alive by launchd (~/dotfiles/launchd/com.codex.appserver.plist).
# --yolo matches cx/cc; append -m <model> or -c model_reasoning_effort=<level>
# per-invocation to override the config default. `cxr --update` updates Codex
# and restarts the long-running server so it uses the new release.
# -m is pinned here, not in ~/.codex/config.toml, because the Codex app owns
# that file and rewrites model= (it has set models no released CLI accepts ->
# every cxr run 400s). Pins also get retired server-side: gpt-6.1-sol began
# 400ing "not supported when using Codex with a ChatGPT account" by 2026-10-26.
# Bump this when a newer model reaches the CLI or the pin 400s; candidates are
# the slugs in ~/.codex/models_cache.json. Verify with
# `codex exec -m <id> "reply ok"` and check the rollout jsonl's model field.
unalias cxr 2>/dev/null
cxr() {
  if [[ "${1:-}" == "--update" ]]; then
    shift
    if (( $# )); then
      echo "usage: cxr --update" >&2
      return 2
    fi

    command codex update || return
    local cxr_uid
    cxr_uid="$(id -u)" || return
    launchctl kickstart -k "gui/${cxr_uid}/com.codex.appserver" || return
    echo "Codex updated and app server restarted. Start a new cxr session."
    return
  fi

  command codex --remote ws://127.0.0.1:4500 --yolo -m gpt-6-astra "$@"
}

# forward ports from a remote box so its dev servers open in this machine's browser
# usage: mini1fwd [thisport:mini1port | port ...]   — ctrl-c to stop
#   default: 3000 3001 3002 (implentio-app ui / app-v3 / api-v2 — the browser
#   calls the api at localhost:3002, so Cognito login breaks without it)
#   mini1fwd 3000            → localhost:3000 here → mini1's 3000
#   mini1fwd 4000:3000 8080  → localhost:4000 here → mini1's 3000, plus 8080 → 8080
_remote_fwd() {  # $1 = short name, $2 = user@host, $3.. = port specs
  local name="$1" target="$2"; shift 2
  local specs=("$@") fwd=() local_p remote_p s
  (( ${#specs[@]} )) || specs=(3000 3001 3002)
  for s in "${specs[@]}"; do
    local_p="${s%%:*}"; remote_p="${s##*:}"
    fwd+=(-L "${local_p}:localhost:${remote_p}")
    echo "http://localhost:${local_p} (this machine) → ${name}:${remote_p}"
  done
  echo "(ctrl-c to stop)"
  local ssh_opts=(-N -o IdentitiesOnly=yes -i ~/.ssh/id_ed25519
                  -o ServerAliveInterval=15 -o ServerAliveCountMax=4 -o ConnectTimeout=15 ${=_remote_ssh_extra[$target]})
  ssh "${ssh_opts[@]}" "${fwd[@]}" "$target" || ssh "${ssh_opts[@]}" "${fwd[@]}" "$target"
}
mini1fwd()    { _remote_fwd mini1 michaelkang@100.122.37.52 "$@" }
mini2fwd()    { _remote_fwd mini2 josephjun@100.119.210.87 "$@" }
thinkpadfwd() { _remote_fwd thinkpad joseph@100.120.144.81 "$@" }
# gcp1 dev servers must bind 41000-41999 (shared box), so the default maps the
# usual local ports onto the first three of that range.
gcp1fwd() {
  (( $# )) || set -- 3000:41000 3001:41001 3002:41002
  _remote_fwd gcp1 jjun@100.66.221.18 "$@"
}

# copy a file (default: newest Desktop screenshot) to a remote box and put the
# remote path on this machine's clipboard, so you can cmd-v it into that box's
# claude code.
# usage: mini1send            → newest ~/Desktop screenshot
#        mini1send some.png   → that file
_remote_send() {  # $1 = short name, $2 = user@host, [$3 = file]
  local name="$1" target="$2" src="$3" dir dest
  if [[ -z "$src" ]]; then
    src=$(print -rl -- ~/Desktop/*.(png|jpg|jpeg)(NDom) 2>/dev/null | head -1)
    [[ -z "$src" ]] && { echo "no image on ~/Desktop"; return 1; }
  fi
  [[ -f "$src" ]] || { echo "no such file: $src"; return 1; }
  local ssh_opts=(-o IdentitiesOnly=yes -i ~/.ssh/id_ed25519
                  -o ServerAliveInterval=15 -o ServerAliveCountMax=4 -o ConnectTimeout=15 ${=_remote_ssh_extra[$target]})
  # ask the remote for the absolute dir: home is /Users/<u> on the minis, /home/<u> on linux
  dir=$(ssh "${ssh_opts[@]}" "$target" 'mkdir -p ~/Desktop/from-mbp && cd ~/Desktop/from-mbp && pwd') || return 1
  [[ "$dir" == /* ]] || { echo "could not resolve the remote dir on $name: $dir"; return 1; }
  # spaces break path detection when pasted (macOS shots also use U+202F), so flatten
  dest="$dir/${${src:t}//[^A-Za-z0-9._-]/_}"
  scp "${ssh_opts[@]}" "$src" "$target:$dest" >/dev/null || return 1
  print -rn -- "$dest" | pbcopy
  echo "sent ${src:t} → $name"
  echo "path copied to clipboard: $dest"
}
mini1send()    { _remote_send mini1 michaelkang@100.122.37.52 "$@" }
mini2send()    { _remote_send mini2 josephjun@100.119.210.87 "$@" }
thinkpadsend() { _remote_send thinkpad joseph@100.120.144.81 "$@" }
gcp1send()     { _remote_send gcp1 jjun@100.66.221.18 "$@" }

export EDITOR='nvim'

export SOPS_AGE_KEY_FILE=~/Implentio/implentio-local-dev-key.txt

# mise (runtime version manager); absent on the Nix dev box, which has its own node
command -v mise >/dev/null && eval "$(mise activate zsh)"

# For direnv to work properly it needs to be hooked into the shell.
command -v direnv >/dev/null && eval "$(direnv hook zsh)"

# Load file storing api keys for things like AI
if [[ -f ~/.api_keys ]]; then
  source ~/.api_keys
fi

# Cache brew prefix for faster startup
BREW_PREFIX=$(brew --prefix 2>/dev/null)

# fzf shell integration (Ctrl+R, Ctrl+T, Alt+C)
if [[ -n "$BREW_PREFIX" ]]; then
  eval "$($BREW_PREFIX/bin/fzf --zsh 2>/dev/null)"
  # Pin fzf to Homebrew version so direnv/nix PATH changes don't cause version conflicts
  __fzfcmd() { echo "$BREW_PREFIX/bin/fzf" }
elif command -v fzf >/dev/null; then
  eval "$(fzf --zsh 2>/dev/null)"
fi

# zsh plugins: Homebrew on macOS, pacman on Arch, the Nix profile elsewhere
_zsh_plugin() {  # $1 = plugin name
  local dir
  for dir in "$BREW_PREFIX/share" /usr/share/zsh/plugins "$HOME/.nix-profile/share"; do
    [[ -f "$dir/$1/$1.zsh" ]] && { source "$dir/$1/$1.zsh"; return }
  done
}

_zsh_plugin zsh-autosuggestions
bindkey '^y' autosuggest-accept

_zsh_plugin zsh-history-substring-search
bindkey '^[[A' history-substring-search-up
bindkey '^[[B' history-substring-search-down

# zsh-syntax-highlighting (must be sourced last)
_zsh_plugin zsh-syntax-highlighting

# OpenRouter key for the walkthrough-video TTS skill.
# Read from the git-ignored stack .env rather than hardcoded — this repo is pushed to GitHub.
__or_env="$HOME/Implentio/stack/main/packages/implentio-app/packages/api-v2/.env"
if [[ -f "$__or_env" ]]; then
  __or_line=$(grep -m1 '^OPENROUTER_API_KEY=' "$__or_env" 2>/dev/null)
  [[ -n "$__or_line" ]] && export "$__or_line"
fi
unset __or_env __or_line

# ---- hive: apiaryOs-enabled Claude Code sessions (see ~/.claude/mods/hive/README.md) ----
# `hive` (bin/hive) = apiaryOs live + capture on, tinted. Plain `claude` loads the same mod so it
# can refuse apiaryOs tools and pin the capture kill switch; same in bash and zsh.
# It starts through agentdeck-claude (Agent Deck's launcher, linked onto PATH per machine) so the
# session is mirrored in the app; on a machine without the link it runs plain claude.
#
# A session that starts with a work account's token (direnv, `claude-as <name>`) loads that
# organization's managed settings, under which the account-status mod cannot switch its
# account (`/account`). So such a session starts on this machine's stored login instead, with
# ACCOUNT_STATUS_START naming the account: the mod sends every request to it from the first
# one, and `/account default` and `/account <name>` switch it either way from there. The
# organization's managed settings do not reach such a session. Kept on the token: with
# CLAUDE_ACCOUNT_IN_PLACE=0, with --bare or --safe-mode (no mods), and on a machine with no
# stored login or without the mod. The status line warns if the mod did not load.
claude() {
  local launcher=claude
  command -v agentdeck-claude >/dev/null 2>&1 && launcher=agentdeck-claude
  if _claude_starts_on_login "$@"; then
    APIARY_CAPTURE_DISABLED=1 env -u CLAUDE_CODE_OAUTH_TOKEN -u AGENTDECK_ACCOUNT \
      ACCOUNT_STATUS_START="$AGENTDECK_ACCOUNT" \
      "$launcher" --plugin-dir ~/.claude/mods/hive "$@"
  else
    APIARY_CAPTURE_DISABLED=1 command "$launcher" --plugin-dir ~/.claude/mods/hive "$@"
  fi
}
# True when this `claude` should start on the stored login and switch to the labelled token's
# account in place (see `claude` above).
_claude_starts_on_login() {
  [ -n "${CLAUDE_CODE_OAUTH_TOKEN:-}" ] && [ -n "${AGENTDECK_ACCOUNT:-}" ] || return 1
  [ "${CLAUDE_ACCOUNT_IN_PLACE:-1}" != 0 ] || return 1
  [ -f "$HOME/.claude/mods/account-status/hooks/register.ts" ] || return 1
  grep -q '"oauthAccount"' "${CLAUDE_CONFIG_DIR:-$HOME}/.claude.json" 2>/dev/null || return 1
  local arg
  for arg in "$@"; do
    case $arg in --bare | --safe-mode) return 1 ;; esac
  done
  return 0
}
export PATH="$HOME/.claude/mods/hive/bin:$PATH"
