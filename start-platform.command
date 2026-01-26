#!/bin/bash
echo "🚀 Initializing Antigravity Test Platform..."

# Ensure we are in the script's directory
cd "$(dirname "$0")"

# Check if ui-tests dependencies are installed
if [ ! -d "ui-tests/node_modules" ]; then
    echo "📦 Installing test runner dependencies (First run only)..."
    cd ui-tests
    npm install
    npx playwright install
    cd ..
fi

# Check if platform dependencies are installed
if [ ! -d "platform/node_modules" ]; then
    echo "📦 Installing platform dependencies..."
    cd platform
    npm install
    cd ..
fi

echo "✅ Environment Ready!"
echo "🌐 Starting Web Interface..."

# Open browser after a slight delay
(sleep 3 && open "http://localhost:3000") &

# Start the Next.js server
cd platform
npm run dev





