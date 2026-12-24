#!/bin/bash
# Ajusta el proyecto iOS que genera "npx cap add ios": permisos, segundo plano, nombre e ícono.
set -euo pipefail
P=ios/App/App/Info.plist

plutil -replace CFBundleDisplayName -string "CicloLima" "$P"
plutil -replace CFBundleDevelopmentRegion -string "es" "$P"
plutil -replace NSLocationWhenInUseUsageDescription -string "CicloLima usa tu ubicación para guiarte por las ciclovías." "$P"
plutil -replace NSLocationAlwaysAndWhenInUseUsageDescription -string "Para seguir guiándote con voz cuando bloqueas la pantalla o usas otra app, CicloLima necesita tu ubicación también en segundo plano." "$P"
plutil -replace NSLocationAlwaysUsageDescription -string "Para seguir guiándote con voz cuando bloqueas la pantalla o usas otra app, CicloLima necesita tu ubicación también en segundo plano." "$P"
# GPS y voz con la pantalla bloqueada
plutil -replace UIBackgroundModes -json '["location","audio"]' "$P"
# la copia de seguridad automática se ve en Archivos → En mi iPhone → CicloLima
plutil -replace UIFileSharingEnabled -bool YES "$P"
plutil -replace LSSupportsOpeningDocumentsInPlace -bool YES "$P"
plutil -replace UISupportedInterfaceOrientations -json '["UIInterfaceOrientationPortrait"]' "$P"
# navegación en la pantalla de bloqueo y en la Dynamic Island (Actividad en vivo)
plutil -replace NSSupportsLiveActivities -bool YES "$P"
plutil -replace NSSupportsLiveActivitiesFrequentUpdates -bool YES "$P"
# asistente de voz: micrófono y reconocimiento de voz (en el iPhone)
plutil -replace NSMicrophoneUsageDescription -string "Para que le hables a CicloLima mientras pedaleas: «¿cuánto me falta?», «llévame a casa», «aquí hay ciclovía»." "$P"
plutil -replace NSSpeechRecognitionUsageDescription -string "CicloLima convierte lo que dices en comandos, dentro de tu iPhone." "$P"
# Siri: que entienda también «Ciclo Lima» separado
plutil -replace INAlternativeAppNames -json '[{"INAlternativeAppName":"Ciclo Lima"}]' "$P"
# sensores del Apple Watch desde la app Salud (solo los lee; CicloLima-salud.ipa)
plutil -replace NSHealthShareUsageDescription -string "CicloLima lee los pisos, pasos y pulso que midió tu Apple Watch durante el viaje para aprender dónde hay gradas." "$P"
# contestar sí / no moviendo la cabeza con los AirPods
plutil -replace NSMotionUsageDescription -string "Para que contestes las preguntas de CicloLima moviendo la cabeza con tus AirPods: asentir es sí, negar es no." "$P"
plutil -remove UIRequiredDeviceCapabilities "$P" || true
plutil -lint "$P"

# ícono (1024 px) y pantalla de inicio: el ícono centrado sobre gris claro
A=ios/App/App/Assets.xcassets
cp icon-1024.png "$A/AppIcon.appiconset/AppIcon-512@2x.png" >/dev/null
sips -s format png -p 2732 2732 --padColor F2F2F7 icon-512.png --out splash.png >/dev/null
for f in "$A"/Splash.imageset/*.png; do cp splash.png "$f"; done
rm splash.png
echo "Proyecto iOS ajustado"
