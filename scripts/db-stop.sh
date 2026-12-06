#!/usr/bin/env bash
# Stop the local PostgreSQL container (data stays in the podman volume).
set -euo pipefail
NAME="${PG_CONTAINER:-ashoka-pg}"
if podman container exists "$NAME" >/dev/null 2>&1; then
  podman stop "$NAME" >/dev/null && echo "Stopped '$NAME'."
else
  echo "No container named '$NAME'."
fi
