#!/usr/bin/env bash
# Start the local PostgreSQL 16 instance with rootless Podman.
set -euo pipefail

NAME="${PG_CONTAINER:-ashoka-pg}"
VOLUME="${PG_VOLUME:-ashoka_pgdata}"
PORT="${PG_PORT:-5433}"

if ! command -v podman >/dev/null 2>&1; then
  echo "podman is not installed. Install podman or use a PostgreSQL URL in DATABASE_URL." >&2
  exit 1
fi

if podman container exists "$NAME" >/dev/null 2>&1; then
  if [ "$(podman inspect -f '{{.State.Running}}' "$NAME")" = "true" ]; then
    echo "PostgreSQL is already running in container '$NAME' on port $PORT."
    exit 0
  fi
  echo "Starting existing container '$NAME'…"
  podman start "$NAME" >/dev/null
else
  echo "Creating PostgreSQL 16 container '$NAME' on port $PORT…"
  podman run -d \
    --name "$NAME" \
    -e POSTGRES_PASSWORD=ashoka \
    -e POSTGRES_USER=ashoka \
    -e POSTGRES_DB=ashoka_library \
    -p "$PORT:5432" \
    -v "$VOLUME:/var/lib/postgresql/data" \
    docker.io/library/postgres:16-alpine >/dev/null
fi

echo -n "Waiting for PostgreSQL"
for _ in $(seq 1 40); do
  if podman exec "$NAME" pg_isready -U ashoka -d ashoka_library >/dev/null 2>&1; then
    echo " — ready."
    echo "DATABASE_URL=postgresql://ashoka:ashoka@127.0.0.1:$PORT/ashoka_library"
    exit 0
  fi
  echo -n "."
  sleep 1
done

echo " — timed out. Check 'podman logs $NAME'." >&2
exit 1
