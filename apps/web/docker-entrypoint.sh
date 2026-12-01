#!/bin/sh
# Reads the proxy key, then starts the official nginx entrypoint.
# The vendor key and the staff password never enter this process.
set -eu

SECRETS_FILE=/run/secrets/local-secrets

if [ ! -f "$SECRETS_FILE" ]; then
  echo 'Mount .local-secrets at /run/secrets/local-secrets.' >&2
  exit 1
fi

quote_api_key=

while IFS= read -r line || [ -n "$line" ]; do
  line=$(printf '%s' "$line" | tr -d '\r')
  case "$line" in
    ''|\#*) continue ;;
  esac
  key=${line%%=*}
  value=${line#*=}
  key=$(printf '%s' "$key" | tr -d '[:space:]')
  value=$(printf '%s' "$value" | sed 's/^[[:space:]]*//; s/[[:space:]]*$//')
  case "$value" in
    \"*\") value=${value#\"}; value=${value%\"} ;;
    \'*\') value=${value#\'}; value=${value%\'} ;;
  esac
  case "$key" in
    QUOTE_API_KEY) quote_api_key=$value ;;
  esac
done < "$SECRETS_FILE"

# Environment values win, matching dotenv. They are optional in Compose.
if [ -n "${QUOTE_API_KEY:-}" ]; then
  quote_api_key=$QUOTE_API_KEY
fi

# Keep this check aligned with the web edge config and the quote API config.
key_length=${#quote_api_key}
case "$quote_api_key" in
  ''|*[!A-Za-z0-9_-]*)
    echo 'QUOTE_API_KEY must be 16-128 letters, digits, underscores, or hyphens.' >&2
    exit 1
    ;;
esac
if [ "$key_length" -lt 16 ] || [ "$key_length" -gt 128 ]; then
  echo 'QUOTE_API_KEY must be 16-128 letters, digits, underscores, or hyphens.' >&2
  exit 1
fi
case "$quote_api_key" in
  replace-me|changeme|dev-quote-api-key)
    echo 'QUOTE_API_KEY is still a placeholder. Set a private value in .local-secrets.' >&2
    exit 1
    ;;
esac

export QUOTE_API_KEY="$quote_api_key"

exec /docker-entrypoint.sh "$@"
