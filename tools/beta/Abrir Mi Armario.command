#!/bin/zsh
# Doble clic para abrir Mi Armario: comprueba Node.js, arranca la app y abre el navegador.
cd "$(dirname "$0")"
export PATH="$HOME/.local/bin:/usr/local/bin:/opt/homebrew/bin:$PATH"
# Quita la marca «descargado de internet» para que macOS deje usar el recorte y el QR incluidos.
xattr -dr com.apple.quarantine . 2>/dev/null

if ! command -v node >/dev/null 2>&1; then
  echo "Mi Armario necesita Node.js (gratis) para funcionar."
  echo "Se abre la página de descarga: instala la versión LTS para macOS y vuelve a abrir este archivo."
  open "https://nodejs.org/es/download"
  read -k1 "?Pulsa una tecla para cerrar…"
  exit 1
fi

echo "Mi Armario está en marcha. Deja esta ventana abierta mientras lo uses; ciérrala para apagarlo."
ARMARIO_OPEN=1 node server.js
