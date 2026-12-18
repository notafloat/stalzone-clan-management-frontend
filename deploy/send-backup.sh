#!/usr/bin/env bash
# Sends a backup file to a Telegram chat, so a copy survives losing the server.
# Settings come from the environment or from .env: TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID.
# Without them it does nothing, and the backup stays on the server only.
set -euo pipefail
cd "$(dirname "$0")/.."

file="${1:?usage: send-backup.sh FILE}"
# Telegram bots can upload files up to 50 MB.
max_bytes=$((49 * 1024 * 1024))

# Empty if it isn't set. A missing one must not end the script: under pipefail grep would.
setting() {
  local name="$1"
  if [ -n "${!name:-}" ]; then
    printf '%s' "${!name}"
  elif [ -f .env ]; then
    { grep -E "^${name}=" .env || true; } | tail -n 1 | cut -d= -f2- | tr -d '\r' | sed -e 's/^["'\'']//' -e 's/["'\'']$//'
  fi
}

token="$(setting TELEGRAM_BOT_TOKEN)"
chat="$(setting TELEGRAM_CHAT_ID)"
api="$(setting TELEGRAM_API_URL)"
api="${api:-https://api.telegram.org}"

if [ -z "$token" ] || [ -z "$chat" ]; then
  echo "$(date '+%F %T') Telegram is not set up: the backup stays on the server only"
  exit 0
fi

size=$(wc -c <"$file")
if [ "$size" -gt "$max_bytes" ]; then
  echo "$(date '+%F %T') $file is $((size / 1024 / 1024)) MB, over Telegram's 50 MB limit: not sent" >&2
  exit 1
fi

caption="MOZG: резервная копия базы $(basename "$file") ($((size / 1024)) КБ)"
# The token is part of the address, so curl's own messages are kept short and never echo it.
if ! response=$(curl -sS --max-time 300 \
  -F "chat_id=${chat}" \
  -F "caption=${caption}" \
  -F "document=@${file}" \
  "${api}/bot${token}/sendDocument" 2>&1); then
  echo "$(date '+%F %T') could not reach Telegram" >&2
  exit 1
fi

if printf '%s' "$response" | grep -q '"ok":true'; then
  echo "$(date '+%F %T') sent $(basename "$file") to Telegram"
else
  description=$(printf '%s' "$response" | sed -n 's/.*"description":"\([^"]*\)".*/\1/p')
  echo "$(date '+%F %T') Telegram refused the backup: ${description:-unknown error}" >&2
  exit 1
fi
