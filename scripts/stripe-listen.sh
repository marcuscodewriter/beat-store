#!/usr/bin/env bash
#
# Forwards Stripe test events to the local webhook route.
#
#   npm run stripe:listen
#
# Authenticates with STRIPE_SECRET_KEY from .env.local rather than the CLI's
# stored credentials, which are a restricted key that silently expires after
# 90 days and then fails with `api_key_expired`.
#
set -euo pipefail

cd "$(dirname "$0")/.."

if [ ! -f .env.local ]; then
  echo "No .env.local found. Copy .env.example and fill it in first." >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
. ./.env.local
set +a

if [ -z "${STRIPE_SECRET_KEY:-}" ]; then
  echo "STRIPE_SECRET_KEY is not set in .env.local." >&2
  exit 1
fi

case "$STRIPE_SECRET_KEY" in
  sk_test_*) ;;
  *)
    echo "STRIPE_SECRET_KEY is not a test key. Refusing to forward live events." >&2
    exit 1
    ;;
esac

PORT="${PORT:-3000}"

echo "Forwarding Stripe test events to localhost:$PORT/api/webhooks/stripe"
echo "If the printed secret differs from STRIPE_WEBHOOK_SECRET in .env.local,"
echo "update it and restart the dev server."
echo

exec stripe listen \
  --api-key "$STRIPE_SECRET_KEY" \
  --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired,charge.refunded \
  --forward-to "localhost:$PORT/api/webhooks/stripe"
