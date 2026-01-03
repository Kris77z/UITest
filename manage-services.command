#!/bin/bash
set -e

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"

start_demo_app() {
  echo "Starting demo-app (http://127.0.0.1:3002)..."
  cd "$ROOT_DIR/demo-app"
  if [ ! -d "node_modules" ]; then
    echo "Installing demo-app dependencies..."
    npm install
  fi
  nohup npm run dev -- --port 3002 --hostname 127.0.0.1 > demo-app.dev.log 2>&1 &
  echo $! > demo-app.pid
}

start_platform() {
  echo "Starting platform (http://127.0.0.1:3003)..."
  cd "$ROOT_DIR/platform"
  if [ ! -d "node_modules" ]; then
    echo "Installing platform dependencies..."
    npm install
  fi
  nohup npm run dev -- --port 3003 --hostname 127.0.0.1 > platform.dev.log 2>&1 &
  echo $! > platform.pid
}

start_agent_service() {
  echo "Starting agent-service (http://127.0.0.1:8000)..."
  cd "$ROOT_DIR/agent-service"
  if [ ! -x "./venv/bin/python" ]; then
    echo "Missing venv: run setup in agent-service/venv first."
    exit 1
  fi
  PYTHONUNBUFFERED=1 nohup ./venv/bin/python main.py > agent-service.dev.log 2>&1 &
  echo $! > agent-service.pid
}

stop_service() {
  local name="$1"
  local pid_file="$2"
  if [ -f "$pid_file" ]; then
    local pid
    pid="$(cat "$pid_file")"
    if [ -n "$pid" ]; then
      echo "Stopping $name (pid $pid)..."
      kill "$pid" >/dev/null 2>&1 || true
    fi
    rm -f "$pid_file"
  else
    echo "$name not running (no pid file)."
  fi
}

status_service() {
  local name="$1"
  local pid_file="$2"
  if [ -f "$pid_file" ]; then
    local pid
    pid="$(cat "$pid_file")"
    if [ -n "$pid" ]; then
      echo "$name: pid $pid (pid file present)"
      return
    fi
  fi
  echo "$name: not running"
}

tail_log() {
  local name="$1"
  local log_file="$2"
  if [ -f "$log_file" ]; then
    echo "---- $name log ----"
    tail -n 50 "$log_file"
  else
    echo "$name log not found: $log_file"
  fi
}

menu() {
  echo ""
  echo "Service Manager"
  echo "1) Start all"
  echo "2) Stop all"
  echo "3) Start demo-app"
  echo "4) Stop demo-app"
  echo "5) Start platform"
  echo "6) Stop platform"
  echo "7) Start agent-service"
  echo "8) Stop agent-service"
  echo "9) Status"
  echo "10) Tail logs"
  echo "0) Exit"
  echo ""
}

while true; do
  menu
  read -r -p "Select: " choice
  case "$choice" in
    1)
      start_demo_app
      start_platform
      start_agent_service
      ;;
    2)
      stop_service "demo-app" "$ROOT_DIR/demo-app/demo-app.pid"
      stop_service "platform" "$ROOT_DIR/platform/platform.pid"
      stop_service "agent-service" "$ROOT_DIR/agent-service/agent-service.pid"
      ;;
    3)
      start_demo_app
      ;;
    4)
      stop_service "demo-app" "$ROOT_DIR/demo-app/demo-app.pid"
      ;;
    5)
      start_platform
      ;;
    6)
      stop_service "platform" "$ROOT_DIR/platform/platform.pid"
      ;;
    7)
      start_agent_service
      ;;
    8)
      stop_service "agent-service" "$ROOT_DIR/agent-service/agent-service.pid"
      ;;
    9)
      status_service "demo-app" "$ROOT_DIR/demo-app/demo-app.pid"
      status_service "platform" "$ROOT_DIR/platform/platform.pid"
      status_service "agent-service" "$ROOT_DIR/agent-service/agent-service.pid"
      ;;
    10)
      tail_log "demo-app" "$ROOT_DIR/demo-app/demo-app.dev.log"
      tail_log "platform" "$ROOT_DIR/platform/platform.dev.log"
      tail_log "agent-service" "$ROOT_DIR/agent-service/agent-service.dev.log"
      ;;
    0)
      echo "Bye."
      exit 0
      ;;
    *)
      echo "Invalid selection."
      ;;
  esac
done
