#!/bin/sh
# Update only index.html so a reused web image can link this installation's privacy policy.
set -eu

PLACEHOLDER="__OPENATHLETE_PRIVACY_POLICY_URL__"
INDEX=/usr/share/nginx/html/index.html
POLICY_URL="${PRIVACY_POLICY_URL:-}"

# Unset keeps the placeholder, which the app ignores.
if [ -z "$POLICY_URL" ] || ! grep -qF "$PLACEHOLDER" "$INDEX"; then
  exit 0
fi

if [ "$(printf '%s' "$POLICY_URL" | tr -d '\r\n')" != "$POLICY_URL" ]; then
  echo 'PRIVACY_POLICY_URL must be one line' >&2
  exit 1
fi

# Keep the value safe in both an HTML attribute and a sed replacement.
if ! printf '%s' "$POLICY_URL" | grep -Eq '^(https://[A-Za-z0-9._~:/?#@!$()*+,;=%-]+|/[A-Za-z0-9._~/-]*)$' \
  || [ "${POLICY_URL#//}" != "$POLICY_URL" ]; then
  echo 'PRIVACY_POLICY_URL must be an HTTPS URL or a root-relative path' >&2
  exit 1
fi

sed -i "s|$PLACEHOLDER|$POLICY_URL|g" "$INDEX"
echo 'Web privacy policy link configured'
