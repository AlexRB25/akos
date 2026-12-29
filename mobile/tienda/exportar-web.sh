#!/usr/bin/env bash
# Export web de una app SOLO para capturas de tienda: datos del servidor de ejemplo (localhost:4600) y mapa de OpenStreetMap.
#   tienda/exportar-web.sh <usuario|profesional> <carpeta de salida>
set -e
APP=$1; OUT=$2; cd "$(dirname "$0")/../apps/$APP"
[ -e metro.config.js ] && { echo "ya hay metro.config.js en apps/$APP: no lo toco"; exit 1; }
cat > metro.config.js <<'JS'
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");
const config = getDefaultConfig(__dirname);
const stub = path.resolve(__dirname, "../../tienda/maps-web.js");
config.resolver.resolveRequest = (ctx, name, platform) =>
  platform === "web" && name === "react-native-maps" ? { type: "sourceFile", filePath: stub } : ctx.resolveRequest(ctx, name, platform);
module.exports = config;
JS
trap 'rm -f metro.config.js' EXIT
EXPO_PUBLIC_SUPABASE_URL=http://localhost:4600 EXPO_PUBLIC_SUPABASE_KEY=sb_publishable_demo EXPO_PUBLIC_WEB_URL=https://www.akos.com.mx EXPO_PUBLIC_PRO_URL=https://pro.akos.com.mx \
  npx expo export --platform web --clear --output-dir "$OUT" 2>&1 | tail -3
