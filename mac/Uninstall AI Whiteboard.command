#!/bin/bash
# Removes AI Whiteboard from this Mac: stops it, removes auto-start,
# deletes its files, settings, logs and the Desktop shortcut.
set -uo pipefail

APP_NAME="AI Whiteboard"
LABEL="com.aiwhiteboard.server"
APP_HOME="${AIWB_HOME:-$HOME/Library/Application Support/AIWhiteboard}"
LOG_DIR="${AIWB_LOG_DIR:-$HOME/Library/Logs/AIWhiteboard}"
AGENTS_DIR="${AIWB_AGENTS_DIR:-$HOME/Library/LaunchAgents}"
DESKTOP_DIR="${AIWB_DESKTOP_DIR:-$HOME/Desktop}"

answer="$(osascript -e "button returned of (display dialog \"Remove $APP_NAME from this Mac?

This stops it, removes its auto-start, and deletes its files and your saved AI key.
(Drawings saved in your browser are not affected.)\" with title \"$APP_NAME\" buttons {\"Cancel\", \"Remove\"} default button \"Cancel\")" 2>/dev/null)" || exit 0
[ "$answer" = "Remove" ] || exit 0

launchctl bootout "gui/$(id -u)/$LABEL" >/dev/null 2>&1 || launchctl unload "$AGENTS_DIR/$LABEL.plist" >/dev/null 2>&1 || true
rm -f "$AGENTS_DIR/$LABEL.plist"
rm -rf "$APP_HOME" "$LOG_DIR"
rm -f "$DESKTOP_DIR/$APP_NAME.webloc"

echo "AI Whiteboard has been removed."
osascript -e "display dialog \"$APP_NAME has been removed.\" with title \"$APP_NAME\" buttons {\"OK\"} default button \"OK\"" >/dev/null 2>&1 || true
