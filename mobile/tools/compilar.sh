#!/usr/bin/env bash
# Compila una app de Akos para Google Play en esta PC: AAB (tienda) y APK (instalar directo),
# firmados con la llave de subida de ~/.akos/<paquete>.p12.
# Llaves y contraseñas se leen de K-odi (asistente-pc/datos/claves/akos.env); no se imprimen.
#   tools/compilar.sh usuario|profesional [versionCode] ["qué trae"]
# Copias en Proyectos\negocios\K-ode\proyectos\Akos\apks con una línea en su LEEME.md.
# SIN_PREBUILD=1 reusa la carpeta android/ de la compilación anterior (tras un fallo de Gradle).
set -euo pipefail
cd "$(dirname "$0")/.."

APP="${1:?usuario o profesional}"
case "$APP" in
  usuario) PACKAGE=com.akos.app; PREFIJO=Akos ;;
  profesional) PACKAGE=com.akos.pro; PREFIJO=AkosPro ;;
  *) echo "usuario o profesional"; exit 1 ;;
esac
VERSION_CODE="${2:-${VERSION_CODE:-1}}"
NOTE="${3:-}"
P12="$HOME/.akos/$PACKAGE.p12"
DEST="/c/Users/AlexR/OneDrive/Documentos/Proyectos/negocios/K-ode/proyectos/Akos/apks"
SDK="${ANDROID_HOME:-/c/Users/AlexR/AppData/Local/Android/Sdk}"
APKSIGNER="$(ls -d "$SDK"/build-tools/*/ | sort -V | tail -1)apksigner.bat"
[ -f "$P12" ] || { echo "Falta la llave $P12"; exit 1; }
mkdir -p "$DEST"

clave() { python -c 'import sys; sys.path.insert(0, r"C:\Users\AlexR\source\asistente-pc"); import claves; print(claves.leer("akos").get(sys.argv[1], ""))' "$1"; }
KS_PASS=$(clave "P12_${APP^^}_CLAVE"); [ -n "$KS_PASS" ] || { echo "Falta P12_${APP^^}_CLAVE en K-odi"; exit 1; }
export KS_PASS
export EXPO_PUBLIC_SUPABASE_URL=$(clave SUPABASE_URL)
export EXPO_PUBLIC_SUPABASE_KEY=$(clave SUPABASE_PUBLISHABLE_KEY)
export EXPO_PUBLIC_WEB_URL=https://akos-neon.vercel.app
export EXPO_PUBLIC_PRO_URL=https://akos-pro.vercel.app
export GOOGLE_MAPS_API_KEY=$(clave GOOGLE_MAPS_API_KEY)
export EAS_PROJECT_ID=$(clave "EAS_PROJECT_ID_${APP^^}")
[ -n "$EXPO_PUBLIC_SUPABASE_URL" ] && [ -n "$EXPO_PUBLIC_SUPABASE_KEY" ] || { echo "Faltan las llaves de Supabase en K-odi"; exit 1; }
[ -n "$GOOGLE_MAPS_API_KEY" ] || echo "AVISO: sin GOOGLE_MAPS_API_KEY el mapa sale en gris en Android"
[ -n "$EAS_PROJECT_ID" ] || echo "AVISO: sin EAS_PROJECT_ID_${APP^^} la app no recibe notificaciones push"

cd "apps/$APP"
VERSION=$(node -p 'require("./app.config.js")().expo.version')
NAME=$(node -p 'require("./app.config.js")().expo.name')
echo "$NAME $VERSION (versionCode $VERSION_CODE, $PACKAGE)"

# No usar «gradlew --stop»: detiene también las compilaciones de otros proyectos de esta PC.
# Se espera a que no haya otra compilación de Android corriendo (comparten Gradle y la PC no da para dos).
otra_compilacion() {
  # Se excluye a sí misma por su número de proceso de Windows (y al que la lanzó).
  local yo; yo=$(cat /proc/$$/winpid 2>/dev/null || echo 0)
  local padre; padre=$(cat /proc/$PPID/winpid 2>/dev/null || echo 0)
  powershell -NoProfile -Command "\$o = Get-CimInstance Win32_Process | Where-Object { \$_.ProcessId -ne \$PID -and \$_.ProcessId -ne $yo -and \$_.ProcessId -ne $padre -and \$_.ParentProcessId -ne $yo -and \$_.CommandLine -match 'gradlew|GradleWrapperMain|apk\\.sh|compilar\\.sh' -and \$_.CommandLine -notmatch 'akos' }; if (\$o) { \$o | ForEach-Object { Write-Host ('  ocupado por: ' + \$_.CommandLine.Substring(0, [Math]::Min(90, \$_.CommandLine.Length))) }; exit 0 } else { exit 1 }"
}
while otra_compilacion; do
  echo "Esperando a que termine otra compilación de Android… ($(date +%H:%M))"; sleep 300
done
if [ "${SIN_PREBUILD:-0}" != 1 ]; then
  npx expo prebuild --platform android --clean --no-install
fi
grep -q "applicationId '$PACKAGE'" android/app/build.gradle || { echo "android/ no quedó con $PACKAGE"; exit 1; }
# versionCode de esta compilación
sed -i -E "s/versionCode [0-9]+/versionCode $VERSION_CODE/" android/app/build.gradle

(cd android && ./gradlew bundleRelease assembleRelease -q --no-daemon --max-workers=2 -Pkotlin.compiler.execution.strategy=in-process \
  -PreactNativeArchitectures=arm64-v8a,armeabi-v7a -Pandroid.aapt2.daemonTimeoutMs=1800000 \
  "-Dorg.gradle.jvmargs=-Xmx4096m -XX:MaxMetaspaceSize=1024m")

BASE="${PREFIJO}_v${VERSION}_${VERSION_CODE}_$(date +%F)"
AAB="$DEST/$BASE.aab"; APK="$DEST/$BASE.apk"

# Gradle firma con la llave de depuración: se quita esa firma y se firma con la de subida.
python -c 'import sys,zipfile
src,dst=sys.argv[1:]
with zipfile.ZipFile(src) as a, zipfile.ZipFile(dst,"w",zipfile.ZIP_DEFLATED) as b:
  for i in a.infolist():
    n=i.filename
    if n.startswith("META-INF/") and (n.endswith((".SF",".RSA",".DSA",".EC")) or n=="META-INF/MANIFEST.MF"): continue
    b.writestr(i,a.read(n))' android/app/build/outputs/bundle/release/app-release.aab "$AAB"
jarsigner -sigalg SHA256withRSA -digestalg SHA-256 -storetype PKCS12 -keystore "$P12" -storepass:env KS_PASS "$AAB" "$PACKAGE" >/dev/null
jarsigner -verify "$AAB" | grep -q "jar verified" || { echo "El AAB no quedó firmado"; exit 1; }

"$APKSIGNER" sign --ks "$P12" --ks-type PKCS12 --ks-pass env:KS_PASS --ks-key-alias "$PACKAGE" --key-pass env:KS_PASS \
  --out "$APK" android/app/build/outputs/apk/release/app-release.apk
"$APKSIGNER" verify "$APK" || { echo "El APK no quedó firmado"; exit 1; }
rm -f "$APK.idsig"

[ -f "$DEST/LEEME.md" ] || printf '# Compilaciones de Akos\n\nHechas con `mobile/tools/compilar.sh` del repo `source/akos`. El `.aab` se sube a Google Play; el `.apk` se instala directo. Firmados con las llaves de subida de `~/.akos` (respáldalas: sin ellas no se pueden subir actualizaciones).\n\n| App | Versión | versionCode | Fecha | Archivos | Qué trae |\n|---|---|---|---|---|---|\n' > "$DEST/LEEME.md"
printf '| %s | %s | %s | %s | %s.aab / .apk | %s |\n' "$NAME" "$VERSION" "$VERSION_CODE" "$(date +%F)" "$BASE" "${NOTE:-}" >> "$DEST/LEEME.md"
echo "Listo: $AAB"
echo "       $APK"
