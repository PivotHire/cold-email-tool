#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

START_DEV_SERVER=1
for arg in "$@"; do
  case "$arg" in
    --no-dev-server)
      START_DEV_SERVER=0
      ;;
    --)
      ;;
    *)
      echo "Unknown argument: $arg"
      echo "Usage: pnpm demo:start [--no-dev-server]"
      exit 1
      ;;
  esac
done

if ! command -v pnpm >/dev/null 2>&1; then
  echo "pnpm is required. Install Node LTS and run: corepack enable"
  exit 1
fi

if [[ ! -f .env.local ]]; then
  cp .env.example .env.local
  echo "Created .env.local from .env.example"
fi

if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
  COMPOSE=(docker compose)
elif command -v docker-compose >/dev/null 2>&1; then
  COMPOSE=(docker-compose)
else
  echo "Docker Compose is required for the local Postgres demo database."
  exit 1
fi

"${COMPOSE[@]}" up -d db

echo "Waiting for Postgres..."
for attempt in {1..40}; do
  if "${COMPOSE[@]}" exec -T db pg_isready -U pivothire -d pivothire_dev >/dev/null 2>&1; then
    break
  fi

  if [[ "$attempt" == "40" ]]; then
    echo "Postgres did not become ready in time."
    "${COMPOSE[@]}" logs db
    exit 1
  fi

  sleep 1
done

pnpm install --frozen-lockfile
pnpm db:generate
pnpm demo:seed
pnpm demo:verify:all

if [[ "$START_DEV_SERVER" == "0" ]]; then
  echo "Demo database is ready. Start the app with: pnpm dev"
  exit 0
fi

pnpm dev
