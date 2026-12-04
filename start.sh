#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH"

BIND="127.0.0.1"
FORCE_BUILD=0

for arg in "$@"; do
  case "$arg" in
    --lan)
      BIND="0.0.0.0"
      ;;
    --build)
      FORCE_BUILD=1
      ;;
    *)
      echo "Неизвестный аргумент: $arg"
      echo "Использование: ./start.sh [--lan] [--build]"
      exit 1
      ;;
  esac
done

if ! command -v uv >/dev/null 2>&1; then
  echo "uv не найден. Установите его (см. readme_run.md):"
  echo '  curl -LsSf https://astral.sh/uv/install.sh | sh'
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "npm не найден. Установите Node.js (например: brew install node)."
  exit 1
fi

if [ ! -f "$ROOT_DIR/backend/pyproject.toml" ]; then
  echo "Не найден backend/pyproject.toml. Запускайте скрипт из корня проекта."
  exit 1
fi

# Собираем фронтенд, если dist отсутствует, передан --build, или исходники/lockfile новее dist/index.html
DIST_INDEX="$ROOT_DIR/frontend/dist/index.html"
NEED_BUILD=$FORCE_BUILD
if [ ! -f "$DIST_INDEX" ]; then
  NEED_BUILD=1
elif [ "$ROOT_DIR/frontend/package-lock.json" -nt "$DIST_INDEX" ] || \
     [ -n "$(find "$ROOT_DIR/frontend/src" -type f -newer "$DIST_INDEX" 2>/dev/null | head -n 1)" ]; then
  NEED_BUILD=1
fi

if [ "$NEED_BUILD" -eq 1 ]; then
  echo "Собираю фронтенд..."
  cd "$ROOT_DIR/frontend"
  npm ci
  npm run build
fi

cd "$ROOT_DIR/backend"
uv sync --locked

echo ""
if [ "$BIND" = "127.0.0.1" ]; then
  echo "Откройте в браузере: http://127.0.0.1:8000/"
else
  echo "Сервер запущен в локальной сети (LAN):"
  echo "  http://127.0.0.1:8000/"
  for iface in en0 en1; do
    ip="$(ipconfig getifaddr "$iface" 2>/dev/null || true)"
    if [ -n "$ip" ]; then
      echo "  http://$ip:8000/"
    fi
  done
fi
echo ""

exec uv run --locked uvicorn app.main:app --reload --host "$BIND" --port 8000
