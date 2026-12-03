# Reinstalar CicloLima en el iPhone (cada 7 días): baja la última versión y abre Sideloadly.
# Se ejecuta con doble clic en el acceso directo "Reinstalar CicloLima" del escritorio.
$ErrorActionPreference = 'Stop'
$ipa = Join-Path $env:USERPROFILE 'Downloads\CicloLima.ipa'
$sideloadly = Join-Path $env:LOCALAPPDATA 'Sideloadly\sideloadly.exe'

Write-Host "`n  CicloLima: preparando la reinstalación`n" -ForegroundColor Green

Write-Host '  1/4  Descargando la última versión...'
Invoke-WebRequest 'https://github.com/JLFT2735/ciclolima/releases/download/app/CicloLima.ipa' -OutFile $ipa -UseBasicParsing
Write-Host "       Listo: $ipa"

Write-Host '  2/4  Revisando el servicio de Apple...'
$svc = Get-Service 'Apple Mobile Device Service' -ErrorAction SilentlyContinue
if (-not $svc) { Write-Host '       Falta Apple Mobile Device Support. Instálalo con: winget install Apple.AppleMobileDeviceSupport' -ForegroundColor Yellow }
elseif ($svc.Status -ne 'Running') { Start-Process powershell -Verb RunAs -ArgumentList "-Command Start-Service 'Apple Mobile Device Service'" -Wait }

Write-Host '  3/4  Buscando el iPhone...'
if (Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.FriendlyName -eq 'Apple iPhone' }) { Write-Host '       iPhone conectado.' }
else { Write-Host '       No veo el iPhone: conéctalo con el cable y desbloquéalo.' -ForegroundColor Yellow }

Write-Host '  4/4  Abriendo Sideloadly...'
if (-not (Get-Process sideloadly -ErrorAction SilentlyContinue)) { Start-Process $sideloadly }
Start-Process explorer.exe "/select,`"$ipa`""

Write-Host "`n  Ahora en Sideloadly: arrastra CicloLima.ipa, revisa tu Apple ID y presiona Start." -ForegroundColor Green
Write-Host '  NO borres la app del iPhone antes: se instala encima y conserva todo lo aprendido.'
Write-Host "`n  (Puedes cerrar esta ventana)"
Start-Sleep 20
