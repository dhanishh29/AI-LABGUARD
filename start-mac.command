#!/bin/bash
set -e
cd "$(dirname "$0")"
clear
echo "=========================================="
echo "       AI-LABGUARD - PPE MONITORING"
echo "=========================================="
echo ""
if ! command -v python3 >/dev/null 2>&1; then
  echo "Python 3 is not installed."
  echo "Please install Python 3.10–3.12 from https://www.python.org/downloads/macos/"
  read -p "Press Enter to close..."
  exit 1
fi
if [ ! -d ".venv" ]; then
  echo "[1/4] Preparing local Python environment..."
  python3 -m venv .venv
fi
source .venv/bin/activate
echo "[2/4] Installing/checking required packages (first run can take a few minutes)..."
python -m pip install --quiet --upgrade pip
python -m pip install --quiet -r requirements.txt
echo "[3/4] Loading the PPE detection model..."
echo "The first run downloads model weights. Keep internet connected."
# Start the local web server
python app.py &
SERVER_PID=$!
cleanup(){ kill "$SERVER_PID" 2>/dev/null || true; }
trap cleanup EXIT INT TERM
echo "[4/4] Waiting for AI-LABGUARD to start..."
for i in {1..90}; do
  if curl -fsS http://127.0.0.1:5000/api/status >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
open -a "Google Chrome" http://127.0.0.1:5000 2>/dev/null || open http://127.0.0.1:5000
echo ""
echo "AI-LABGUARD is running at http://127.0.0.1:5000"
echo "Keep this Terminal window open while using the website."
echo "Close this window to stop the local server."
wait "$SERVER_PID"
