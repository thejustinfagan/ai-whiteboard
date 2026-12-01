#!/bin/bash
# =====================================================================
#  AI Whiteboard — one-click installer for macOS (Mac mini, MacBook, iMac)
#
#  Double-click this file. It will:
#    1. Download a private copy of Node.js (no Homebrew, no admin password)
#    2. Install and build the app
#    3. Ask for your AI key in a pop-up window
#    4. Set the app to start by itself every time you log in, and restart
#       itself if it ever crashes
#    5. Open it in your browser and put a shortcut on your Desktop
#
#  Running it again = update (keeps your settings). Safe to re-run.
#  Works on macOS's built-in bash 3.2 — avoid bash 4+ features.
# =====================================================================
set -euo pipefail

APP_NAME="AI Whiteboard"
LABEL="com.aiwhiteboard.server"
NODE_LINE="latest-v22.x"
DEFAULT_PORT=3000

# Overridable for automated testing only.
APP_HOME="${AIWB_HOME:-$HOME/Library/Application Support/AIWhiteboard}"
LOG_DIR="${AIWB_LOG_DIR:-$HOME/Library/Logs/AIWhiteboard}"
AGENTS_DIR="${AIWB_AGENTS_DIR:-$HOME/Library/LaunchAgents}"
DESKTOP_DIR="${AIWB_DESKTOP_DIR:-$HOME/Desktop}"

SRC_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SETTINGS="$APP_HOME/settings.env"
PLIST="$AGENTS_DIR/$LABEL.plist"
INSTALL_LOG="$LOG_DIR/install.log"
UID_NUM="$(id -u)"

mkdir -p "$APP_HOME" "$LOG_DIR" "$AGENTS_DIR"
: > "$INSTALL_LOG"

# ---------- helpers ----------
say()  { printf '\n\033[1;35m==>\033[0m \033[1m%s\033[0m\n' "$*"; }
info() { printf '    %s\n' "$*"; }

# Escape text for use inside an AppleScript string literal.
as_escape() { printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g'; }

alert() { # alert "message"
  osascript -e "display dialog \"$(as_escape "$1")\" with title \"$APP_NAME\" buttons {\"OK\"} default button \"OK\"" >/dev/null 2>&1 || true
}

ask_buttons() { # ask_buttons "message" "Button A" "Button B"  -> prints clicked button
  osascript -e "button returned of (display dialog \"$(as_escape "$1")\" with title \"$APP_NAME\" buttons {\"$2\", \"$3\"} default button \"$3\")"
}

ask_text() { # ask_text "message" [hidden]  -> prints typed text (exit 1 if Cancel)
  local hidden=""
  if [ "${2:-}" = "hidden" ]; then hidden="with hidden answer"; fi
  osascript -e "text returned of (display dialog \"$(as_escape "$1")\" with title \"$APP_NAME\" default answer \"\" $hidden buttons {\"Cancel\", \"OK\"} default button \"OK\")"
}

fail() {
  printf '\n\033[1;31mSetup stopped:\033[0m %s\n' "$*"
  printf 'Details are in: %s\n' "$INSTALL_LOG"
  alert "Setup did not finish.

$*

Details were saved to:
$INSTALL_LOG"
  exit 1
}
trap 'fail "Something unexpected went wrong (line $LINENO)."' ERR

run_logged() { # run a command, sending its output to the install log
  if ! "$@" >>"$INSTALL_LOG" 2>&1; then
    tail -n 30 "$INSTALL_LOG"
    return 1
  fi
}

cat <<'BANNER'

   ╔══════════════════════════════════════╗
   ║      AI Whiteboard — Mac setup       ║
   ╚══════════════════════════════════════╝
   This takes about 2–5 minutes. Leave this window open.
BANNER

[ -f "$SRC_DIR/package.json" ] || fail "Can't find the app files. Keep this file inside the unzipped ai-whiteboard folder (in its 'mac' folder) and try again."

# ---------- 1. Settings (asked first so the rest runs unattended) ----------
say "Step 1 of 5: Settings"
ask_settings=1
if [ -f "$SETTINGS" ]; then
  choice="$(ask_buttons "AI Whiteboard is already set up on this Mac.

Keep your current AI key and settings, or change them?" "Change settings" "Keep settings")" || exit 0
  if [ "$choice" = "Keep settings" ]; then ask_settings=0; fi
fi

if [ "$ask_settings" = 1 ]; then
  provider_choice="$(ask_buttons "Which AI should read your sketches?

• Claude (Anthropic) — recommended
• NVIDIA — uses your NVIDIA developer key" "NVIDIA" "Claude (Anthropic)")" || exit 0

  if [ "$provider_choice" = "NVIDIA" ]; then
    PROVIDER="nvidia"; KEY_VAR="NVIDIA_API_KEY"; KEY_PREFIX="nvapi-"
    KEY_HELP="Paste your NVIDIA API key (it starts with nvapi-).

Get one at build.nvidia.com → pick a vision model → Get API Key."
  else
    PROVIDER="anthropic"; KEY_VAR="ANTHROPIC_API_KEY"; KEY_PREFIX="sk-ant-"
    KEY_HELP="Paste your Anthropic API key (it starts with sk-ant-).

Get one at console.anthropic.com → API Keys → Create Key."
  fi

  while true; do
    API_KEY="$(ask_text "$KEY_HELP" hidden)" || exit 0
    API_KEY="$(printf '%s' "$API_KEY" | tr -d '[:space:]')"
    if [ -z "$API_KEY" ]; then
      alert "The key was empty. Please paste it again."
      continue
    fi
    case "$API_KEY" in
      "$KEY_PREFIX"*) break ;;
      *)
        again="$(ask_buttons "That key doesn't start with $KEY_PREFIX — it may be wrong. Use it anyway?" "Use it anyway" "Paste again")" || exit 0
        if [ "$again" = "Use it anyway" ]; then break; fi
        ;;
    esac
  done

  pw_choice="$(ask_buttons "Anyone on your home/office Wi-Fi will be able to open the whiteboard.

Do you want them to need a password before the AI will run?" "Set a password" "No password")" || exit 0
  ACCESS_CODE=""
  if [ "$pw_choice" = "Set a password" ]; then
    ACCESS_CODE="$(ask_text "Type the password people will need:")" || exit 0
  fi

  umask 077
  {
    echo "# AI Whiteboard settings. Re-run the installer to change them."
    printf 'AI_PROVIDER=%q\n' "$PROVIDER"
    printf '%s=%q\n' "$KEY_VAR" "$API_KEY"
    if [ -n "$ACCESS_CODE" ]; then printf 'ACCESS_CODE=%q\n' "$ACCESS_CODE"; fi
    echo "RATE_LIMIT_PER_MINUTE=20"
    echo "NEXT_TELEMETRY_DISABLED=1"
  } > "$SETTINGS"
  chmod 600 "$SETTINGS"
  umask 022
  info "Settings saved (only your user account can read them)."
else
  info "Keeping your current settings."
fi

# ---------- 2. Node.js (private copy, no admin needed) ----------
say "Step 2 of 5: Getting Node.js"
NODE_DIR="$APP_HOME/node"
case "${AIWB_NODE_PLATFORM:-}" in
  "") case "$(uname -m)" in
        arm64) NODE_PLATFORM="darwin-arm64" ;;
        x86_64) NODE_PLATFORM="darwin-x64" ;;
        *) fail "This Mac's processor type ($(uname -m)) isn't supported." ;;
      esac ;;
  *) NODE_PLATFORM="$AIWB_NODE_PLATFORM" ;;
esac

need_node=1
if [ -x "$NODE_DIR/bin/node" ]; then
  current="$("$NODE_DIR/bin/node" -v 2>/dev/null || true)"
  case "$current" in v22.*) need_node=0; info "Already have Node.js $current" ;; esac
fi

if [ "$need_node" = 1 ]; then
  base="https://nodejs.org/dist/$NODE_LINE"
  sums="$(curl -fsSL "$base/SHASUMS256.txt")" || fail "Couldn't reach nodejs.org. Check the internet connection and try again."
  line="$(printf '%s\n' "$sums" | grep -m 1 -E "node-v[0-9.]+-$NODE_PLATFORM\.tar\.gz$" || true)"
  [ -n "$line" ] || fail "Couldn't find a Node.js download for this Mac."
  file="${line##* }"
  sha="${line%% *}"
  tmp="$(mktemp -d)"
  info "Downloading $file …"
  curl -fL --progress-bar -o "$tmp/$file" "$base/$file" || fail "Node.js download failed. Check the internet connection and try again."
  actual="$(shasum -a 256 "$tmp/$file" | awk '{print $1}')"
  [ "$actual" = "$sha" ] || fail "The Node.js download was damaged (checksum mismatch). Please try again."
  tar -xzf "$tmp/$file" -C "$tmp"
  rm -rf "$NODE_DIR"
  mv "$tmp/${file%.tar.gz}" "$NODE_DIR"
  rm -rf "$tmp"
  info "Installed Node.js $("$NODE_DIR/bin/node" -v)"
fi
export PATH="$NODE_DIR/bin:$PATH"
export NEXT_TELEMETRY_DISABLED=1

# ---------- 3. Copy + build the app ----------
say "Step 3 of 5: Installing the app (the longest step)"

port_in_use() { lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1; }

# Stop the running copy (if any) while we replace its files.
launchctl bootout "gui/$UID_NUM/$LABEL" >/dev/null 2>&1 || true
if [ -f "$APP_HOME/port" ]; then
  old_port="$(cat "$APP_HOME/port")"
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    if port_in_use "$old_port"; then sleep 1; else break; fi
  done
fi

APP_DIR="$APP_HOME/app"
NEW_DIR="$APP_HOME/app.new"
rm -rf "$NEW_DIR"
mkdir -p "$NEW_DIR"
# COPYFILE_DISABLE stops macOS tar from adding hidden "._" files.
( cd "$SRC_DIR" && COPYFILE_DISABLE=1 tar -cf - \
    --exclude 'node_modules' --exclude '.next' --exclude '.git' \
    --exclude '.env' --exclude '.env.local' --exclude 'excalidraw-assets' . ) \
  | ( cd "$NEW_DIR" && tar -xf - )

info "Downloading libraries…"
( cd "$NEW_DIR" && run_logged npm ci --no-audit --no-fund ) || fail "Installing libraries failed. Check the internet connection and try again."
info "Building…"
( cd "$NEW_DIR" && run_logged npm run build ) || fail "Building the app failed."

rm -rf "$APP_DIR"
mv "$NEW_DIR" "$APP_DIR"
info "App installed."

# ---------- 4. Auto-start ----------
say "Step 4 of 5: Setting it to start automatically"

PORT="$DEFAULT_PORT"
while port_in_use "$PORT"; do
  PORT=$((PORT + 1))
  if [ "$PORT" -gt $((DEFAULT_PORT + 20)) ]; then fail "Couldn't find a free network port."; fi
done
if [ "$PORT" != "$DEFAULT_PORT" ]; then info "Port $DEFAULT_PORT is busy, using $PORT instead."; fi
printf '%s\n' "$PORT" > "$APP_HOME/port"

RUN_SH="$APP_HOME/run.sh"
cat > "$RUN_SH" <<RUN
#!/bin/bash
# Started by macOS (launchd). Loads settings and runs the web server.
set -a
. "$SETTINGS"
set +a
cd "$APP_DIR"
exec "$NODE_DIR/bin/node" node_modules/next/dist/bin/next start -H 0.0.0.0 -p $PORT
RUN
chmod 755 "$RUN_SH"

xml_escape() { printf '%s' "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g'; }
cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <!-- caffeinate keeps the Mac from going to sleep while the server runs -->
    <string>/usr/bin/caffeinate</string>
    <string>-is</string>
    <string>/bin/bash</string>
    <string>$(xml_escape "$RUN_SH")</string>
  </array>
  <key>WorkingDirectory</key><string>$(xml_escape "$APP_DIR")</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>ProcessType</key><string>Interactive</string>
  <key>StandardOutPath</key><string>$(xml_escape "$LOG_DIR/server.log")</string>
  <key>StandardErrorPath</key><string>$(xml_escape "$LOG_DIR/server.log")</string>
</dict>
</plist>
PLIST

launchctl bootstrap "gui/$UID_NUM" "$PLIST" >>"$INSTALL_LOG" 2>&1 \
  || launchctl load -w "$PLIST" >>"$INSTALL_LOG" 2>&1 \
  || fail "macOS wouldn't start the background service."

# ---------- 5. Check it works ----------
say "Step 5 of 5: Starting up"
LOCAL_URL="http://localhost:$PORT"
ok=0
for _ in $(seq 1 60); do
  if curl -fs "$LOCAL_URL/api/health" >/dev/null 2>&1; then ok=1; break; fi
  sleep 1
done
[ "$ok" = 1 ] || { tail -n 30 "$LOG_DIR/server.log" 2>/dev/null || true; fail "The app didn't start. The server log is at $LOG_DIR/server.log"; }

HOST_NAME="$(scutil --get LocalHostName 2>/dev/null || hostname -s)"
NET_URL="http://$HOST_NAME.local:$PORT"
IP="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)"

# Desktop shortcut (double-click opens the browser).
if [ -d "$DESKTOP_DIR" ]; then
  cat > "$DESKTOP_DIR/$APP_NAME.webloc" <<WEBLOC
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>URL</key><string>$LOCAL_URL</string></dict></plist>
WEBLOC
fi

# Save the addresses somewhere easy to find later.
{
  echo "AI Whiteboard addresses"
  echo "On this Mac:            $LOCAL_URL"
  echo "Other devices on Wi-Fi: $NET_URL"
  if [ -n "$IP" ]; then echo "If that doesn't work:   http://$IP:$PORT"; fi
} > "$APP_HOME/ADDRESSES.txt"

open "$LOCAL_URL" >/dev/null 2>&1 || true

msg="✅ AI Whiteboard is running!

On this Mac: $LOCAL_URL
(there's also a shortcut on your Desktop)

From any phone, iPad or computer on the same Wi-Fi:
$NET_URL"
if [ -n "$IP" ]; then msg="$msg
or http://$IP:$PORT"; fi
msg="$msg

It starts by itself whenever you log in to this Mac. You can close this window."

say "Done!"
printf '%s\n\n' "$msg"
alert "$msg"
trap - ERR
