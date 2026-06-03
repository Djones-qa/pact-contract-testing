#!/usr/bin/env bash
# can-i-deploy.sh — Check if a service version is safe to deploy
#
# Usage: ./scripts/can-i-deploy.sh <pacticipant> <version>
#   e.g. ./scripts/can-i-deploy.sh order-service abc1234
#
# Exits 0 if safe to deploy, 1 if not.

set -euo pipefail

PACTICIPANT="${1:?Usage: $0 <pacticipant> <version>}"
VERSION="${2:?Usage: $0 <pacticipant> <version>}"
BROKER_URL="${PACT_BROKER_BASE_URL:-http://localhost:9292}"

echo ""
echo "🚦 can-i-deploy check"
echo "   Pacticipant : $PACTICIPANT"
echo "   Version     : $VERSION"
echo "   Broker      : $BROKER_URL"
echo ""

ARGS=(
  can-i-deploy
  --pacticipant "$PACTICIPANT"
  --version "$VERSION"
  --broker-base-url "$BROKER_URL"
  --output table
)

if [[ -n "${PACT_BROKER_TOKEN:-}" ]]; then
  ARGS+=(--broker-token "$PACT_BROKER_TOKEN")
fi

npx @pact-foundation/pact-broker "${ARGS[@]}"
