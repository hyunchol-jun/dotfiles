#!/bin/sh
# Symlink the Matt Pocock agent skills from ~/.claude/skills into ~/.codex/skills
# so Codex (cxr) can use them. Idempotent; skips anything already present.
# The video/HyperFrames skills were linked by hand earlier and are left alone.

set -eu

# No Codex skills on a shared machine that manages its own instructions (the
# GCP dev box); see scripts/shared-machine-prune.sh.
if grep -q devbox-managed "$HOME/.claude/CLAUDE.md" 2>/dev/null; then
  exit 0
fi

SRC="$HOME/.claude/skills"
DST="$HOME/.codex/skills"
mkdir -p "$DST"

SKILLS="grill-with-docs improve-codebase-architecture setup-matt-pocock-skills \
to-spec to-tickets implement wayfinder prototype research tdd \
domain-modeling codebase-design code-review resolving-merge-conflicts \
grill-me handoff wait-what grilling writing-for-agents implement-tickets \
implement-spec pr retro wt tmux-split"

for s in $SKILLS; do
  if [ -e "$DST/$s" ]; then
    continue
  elif [ -d "$SRC/$s" ]; then
    ln -s "../../.claude/skills/$s" "$DST/$s"
    echo "linked: $s"
  else
    echo "missing in $SRC: $s" >&2
  fi
done
