#!/usr/bin/env bash
# Compila el front apuntando al servicio público y lo publica en Vercel como producción.
# Necesita el CLI de Vercel con la sesión iniciada y el de Doppler, de donde sale el App ID de Privy.
#
#   desplegar.sh                            usa https://raiz-api.suchima.com
#   RAIZ_API=https://otro.servicio desplegar.sh
set -euo pipefail

raiz="$(cd "$(dirname "$0")/../.." && pwd)"
api="${RAIZ_API:-https://raiz-api.suchima.com}"
# El nombre de la carpeta es el del proyecto en Vercel: así cada publicación cae en el mismo sitio.
salida="$(mktemp -d)/semillero-de-metas"

# El App ID de Privy es público: viaja en el navegador. El secreto de la app no se usa en el front.
if [ -z "${VITE_PRIVY_APP_ID:-}" ]; then
  VITE_PRIVY_APP_ID="$(doppler secrets get PRIVY_APP_ID --project raiz-contrato-meta --config dev --plain)"
fi
export VITE_PRIVY_APP_ID
export VITE_API_URL="$api"

cd "$raiz/frontend"
npm ci --no-audit --no-fund
npx tsc -b
npx vite build --outDir "$salida" --emptyOutDir

# Parte del front todavía llama al servicio con la dirección local escrita a mano:
# se cambia en lo ya compilado, sin tocar el código.
{ grep -rl 'http://localhost:4010' "$salida/assets" || true; } | while IFS= read -r archivo; do
  sed -i "s#http://localhost:4010#$api#g" "$archivo"
done
if grep -rq 'localhost:4010' "$salida/assets"; then
  echo "Quedaron llamadas a localhost en lo compilado" >&2
  exit 1
fi

cd "$salida"
vercel deploy --prod --yes
