#!/bin/bash
set -e

usage() {
  echo "Usage:"
  echo "  ./start-all.command all"
  echo "  ./start-all.command demo-app"
  echo "  ./start-all.command platform"
  echo "  ./start-all.command agent-service"
}

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "🚀 Starting Antigravity local stack..."

start_demo_app() {
  echo "🧪 Starting demo-app (http://127.0.0.1:3002)..."
  cd "$ROOT_DIR/demo-app"
  if [ ! -d "node_modules" ]; then
    echo "📦 Installing demo-app dependencies..."
    npm install
  fi
  nohup npm run dev -- --port 3002 --hostname 127.0.0.1 > demo-app.dev.log 2>&1 &
  echo $! > demo-app.pid
}

start_platform() {
  echo "🧭 Starting platform (http://127.0.0.1:3003)..."
  cd "$ROOT_DIR/platform"
  if [ ! -d "node_modules" ]; then
    echo "📦 Installing platform dependencies..."
    npm install
  fi
  nohup npm run dev -- --port 3003 --hostname 127.0.0.1 > platform.dev.log 2>&1 &
  echo $! > platform.pid
}

start_agent_service() {
  echo "🤖 Starting agent-service (http://127.0.0.1:8000)..."
  cd "$ROOT_DIR/agent-service"
  if [ ! -x "./venv/bin/python" ]; then
    echo "❌ Missing venv: run setup in agent-service/venv first."
    exit 1
  fi
  PYTHONUNBUFFERED=1 nohup ./venv/bin/python main.py > agent-service.dev.log 2>&1 &
  echo $! > agent-service.pid
}

case "${1:-all}" in
  all)
    start_demo_app
    start_platform
    start_agent_service
    ;;
  demo-app)
    start_demo_app
    ;;
  platform)
    start_platform
    ;;
  agent-service)
    start_agent_service
    ;;
  *)
    usage
    exit 1
    ;;
esac

echo "✅ All services started."
echo "Demo App:    http://127.0.0.1:3002"
echo "Platform UI: http://127.0.0.1:3003"
echo "Agent API:   http://127.0.0.1:8000"
