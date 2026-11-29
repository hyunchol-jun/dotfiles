#!/usr/bin/env bash
# Package setup for a Linux machine where we have Nix but no sudo (the shared
# GCP dev box, gcp1). Everything lands in the user's own Nix profile. Idempotent.
set -euo pipefail

PACKAGES=(
  tmux  # Debian 12 ships 3.3a, which draws our status line one row too high
  zsh
  zsh-autosuggestions
  zsh-syntax-highlighting
  zsh-history-substring-search
  neovim
  ripgrep
  fd
  fzf
  zoxide
  jq
  lazygit
  yazi
  mosh
  netcat-openbsd  # nc, used by bin/dev-up to wait for ports
  typescript-language-server
)

installed=$(nix profile list 2>/dev/null | sed 's/\x1b\[[0-9;]*m//g' | awk '/^Name:/ {print $2}')
missing=()
for pkg in "${PACKAGES[@]}"; do
  grep -qxF "$pkg" <<<"$installed" || missing+=("nixpkgs#$pkg")
done
if [[ ${#missing[@]} -gt 0 ]]; then
  echo "==> Installing Nix packages: ${missing[*]}"
  nix profile add "${missing[@]}"
else
  echo "==> Nix packages already installed"
fi

# zsh as the interactive shell. Without sudo the login shell cannot be changed
# (and a Nix zsh is not in /etc/shells), so bash hands over to zsh instead. It
# runs at the end of ~/.bashrc, after the machine's own settings are loaded, so
# zsh inherits them. `NO_ZSH=1 bash` gets a plain bash.
BASHRC="$HOME/.bashrc"
if ! grep -q 'dotfiles: hand over to zsh' "$BASHRC" 2>/dev/null; then
  echo "==> Making interactive bash start zsh..."
  cat >> "$BASHRC" <<'BASHRC_EOF'

# dotfiles: hand over to zsh (see ~/dotfiles/scripts/nix.sh)
if [ -z "${NO_ZSH:-}" ] && [ -t 1 ] && command -v zsh >/dev/null 2>&1; then
  exec zsh
fi
BASHRC_EOF
fi
