#!/bin/bash
set -e

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"

stop_service() {
  local name="$1"
  local pid_file="$2"
  if [ -f "$pid_file" ]; then
    local pid
    pid="$(cat "$pid_file")"
    if [ -n "$pid" ]; then
      echo "🛑 Stopping $name (pid $pid)..."
      kill "$pid" >/dev/null 2>&1 || true
    fi
    rm -f "$pid_file"
  else
    echo "ℹ️  $name not running (no pid file)."
  fi
}

usage() {
  echo "Usage:"
  echo "  ./stop-all.command all"
  echo "  ./stop-all.command demo-app"
  echo "  ./stop-all.command platform"
  echo "  ./stop-all.command agent-service"
}

case "${1:-all}" in
  all)
    stop_service "demo-app" "$ROOT_DIR/demo-app/demo-app.pid"
    stop_service "platform" "$ROOT_DIR/platform/platform.pid"
    stop_service "agent-service" "$ROOT_DIR/agent-service/agent-service.pid"
    ;;
  demo-app)
    stop_service "demo-app" "$ROOT_DIR/demo-app/demo-app.pid"
    ;;
  platform)
    stop_service "platform" "$ROOT_DIR/platform/platform.pid"
    ;;
  agent-service)
    stop_service "agent-service" "$ROOT_DIR/agent-service/agent-service.pid"
    ;;
  *)
    usage
    exit 1
    ;;
esac

echo "✅ Stop request sent."
