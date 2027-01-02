#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PY_DIR="${REPO_ROOT}/engines/afiliops-py"
PY_PORT="${AFILIOPS_PY_PORT:-8001}"
VENV_PY="${PY_DIR}/.venv/bin/python"

if [[ ! -x "${VENV_PY}" ]]; then
  echo "[AfiliOps Polyglot] Creating Python virtualenv in ${PY_DIR}/.venv ..."
  python3 -m venv "${PY_DIR}/.venv"
  "${VENV_PY}" -m pip install -e "${PY_DIR}[dev]" --quiet
fi

echo "[AfiliOps Polyglot] Starting Python FastAPI Engine on http://127.0.0.1:${PY_PORT} (port 8000 kept free for Luna BE-Local-Engine)..."
(cd "${PY_DIR}" && "${VENV_PY}" -m uvicorn app.main:app --host 127.0.0.1 --port "${PY_PORT}") &
PY_PID=$!

cleanup() {
  if kill -0 "${PY_PID}" 2>/dev/null; then
    kill "${PY_PID}" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

echo "[AfiliOps Polyglot] Starting Next.js Gateway on http://localhost:3000 ..."
cd "${REPO_ROOT}"
npm run dev
