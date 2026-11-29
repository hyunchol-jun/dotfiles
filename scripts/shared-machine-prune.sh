#!/bin/sh
# Runs after Dotbot links everything. On a shared machine that manages its own
# ~/.claude/CLAUDE.md (the GCP dev box), drop what does not apply there:
#   * wiki: the Obsidian vault is not on that machine
#   * cxr:  the Codex app server runs on the minis only
#   * all Codex skill links (scripts/link-codex-skills.sh also skips there)
# Idempotent; a no-op everywhere else.

grep -q devbox-managed "$HOME/.claude/CLAUDE.md" 2>/dev/null || exit 0

for dir in "$HOME/.claude/skills" "$HOME/.agents/skills"; do
  for skill in wiki cxr; do
    if [ -L "$dir/$skill" ]; then
      rm "$dir/$skill"
      echo "removed $dir/$skill"
    fi
  done
done

if [ -d "$HOME/.codex/skills" ]; then
  find "$HOME/.codex/skills" -maxdepth 1 -type l -lname '*.claude/skills/*' -exec rm {} +
  rmdir "$HOME/.codex/skills" 2>/dev/null || true
fi
