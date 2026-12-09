#!/usr/bin/env bash
# Instala o APK no emulador e roda os roteiros. Capturas e logs em saida-e2e/.
set -uo pipefail
apk="$1"
mkdir -p saida-e2e
adb install -r "$apk"
adb logcat -c || true
# o emulador do CI às vezes trava o launcher e mostra "Pixel Launcher isn't
# responding" por cima do app; esconde esses avisos (só vale no emulador)
adb shell settings put global hide_error_dialogs 1 || true
adb shell settings put global anr_show_background 0 || true
maestro test apps/mobile/.maestro/fluxos \
  -e EMAIL="$E2E_EMAIL" -e SENHA="$E2E_SENHA" \
  --format junit --output saida-e2e/resultado.xml \
  --test-output-dir saida-e2e --debug-output saida-e2e/debug
codigo=$?
adb logcat -d -s ReactNativeJS:V AndroidRuntime:E > saida-e2e/logcat.txt || true
exit $codigo
