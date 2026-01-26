@echo off
echo Starting Antigravity Testing Platform...
cd platform
if not exist node_modules call npm install
echo Opening Browser...
start http://localhost:3000
echo Starting Server...
npm run dev
pause






