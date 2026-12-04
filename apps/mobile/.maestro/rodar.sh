#!/usr/bin/env bash
# Instala o APK no emulador e roda os roteiros. Capturas e logs em saida-e2e/.
set -uo pipefail
apk="$1"
mkdir -p saida-e2e
adb install -r "$apk"
adb logcat -c || true
maestro test apps/mobile/.maestro/fluxos \
  -e EMAIL="$E2E_EMAIL" -e SENHA="$E2E_SENHA" \
  --format junit --output saida-e2e/resultado.xml \
  --test-output-dir saida-e2e --debug-output saida-e2e/debug
codigo=$?
adb logcat -d -s ReactNativeJS:V AndroidRuntime:E > saida-e2e/logcat.txt || true
exit $codigo
