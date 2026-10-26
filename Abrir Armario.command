#!/bin/zsh
# Doble clic para abrir Mi Armario: arranca el servidor (si no está ya en marcha) y abre el navegador.
cd "$(dirname "$0")"
export PATH="$HOME/.local/bin:/usr/local/bin:/opt/homebrew/bin:$PATH"
URL="http://localhost:4321"

if lsof -nP -iTCP:4321 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Mi Armario ya está en marcha."
  open "$URL"
  exit 0
fi

(sleep 1 && open "$URL") &
echo "Mi Armario en $URL — cierra esta ventana para apagarlo."
node server.js
