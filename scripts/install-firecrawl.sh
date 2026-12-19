#!/usr/bin/env bash
# Firecrawl (https://github.com/firecrawl/firecrawl): web search + clean page scraping
# for research (competitors, prices, search results, sources AI answers cite).
# Owner, 2 Dec 2026: "install this and say other agents also to install this, helps in research".
#
# Installs the Firecrawl CLI and its Claude Code skills (~/.claude/skills/firecrawl*).
# No API key: the free keyless tier (about 1,000 credits a month).
# Safe to run again: it skips what is already installed.
# Every agent runs it at the start of a session (see CLAUDE.md): bash scripts/install-firecrawl.sh
set -u
VERSION="1.30.0"

if ! command -v firecrawl >/dev/null 2>&1 || [ "$(firecrawl --version 2>/dev/null)" != "$VERSION" ]; then
  npm install -g "firecrawl-cli@$VERSION" --no-fund --no-audit >/dev/null 2>&1 || { echo "firecrawl: npm install failed"; exit 1; }
fi

if [ ! -d "$HOME/.claude/skills/firecrawl-search" ]; then
  # Core skills only. Never run "firecrawl setup defaults" / "make defaults": that turns off the built-in web tools.
  firecrawl setup core -g -a claude-code -y >/dev/null 2>&1 || { echo "firecrawl: skills install failed"; exit 1; }
fi

echo "firecrawl $(firecrawl --version) ready (keyless). Try: firecrawl search \"3d miniature price india\" --limit 5"
