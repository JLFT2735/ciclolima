# CicloLima — contexto del proyecto

App web (PWA) para navegar en bicicleta o scooter por las **ciclovías de Lima**, con voz en español.
Dueño: Jose Luis (JLFT2735). Usa **iPhone**. Vive en Av. Costanera, San Miguel; trabaja en Huawei, Calle Las Begonias 415, San Isidro.

- Repo: https://github.com/JLFT2735/ciclolima
- En vivo: https://jlft2735.github.io/ciclolima/ (GitHub Pages, rama `main`, raíz)
- Se instala en el iPhone desde Safari → Compartir → "Agregar a pantalla de inicio".
- Responder y escribir la interfaz **en español**. El usuario prefiere pasos simples y que se pruebe todo antes de entregar.

## Archivos
- `index.html` — toda la app (HTML + CSS + JS en un solo archivo, ~1150 líneas). Sin build. Es la misma para la web y la app iPhone (detecta `NATIVE`).
- `manifest.json`, `icon-192.png`, `icon-512.png` — PWA.
- Librería: Leaflet 1.9.4 desde cdnjs. Nada más.
- App iPhone (Capacitor 9, SPM): `package.json`, `capacitor.config.json` (appId **`pe.ciclolima.app`** — NO cambiar, ni `server.iosScheme/hostname`: si cambian se pierden los datos guardados al reinstalar), `scripts/build-www.mjs` (copia a `www/` e inyecta `capacitor.js`), `scripts/ios-setup.sh` (Info.plist: permisos, `UIBackgroundModes` location+audio, ícono), `.github/workflows/ios.yml`, `native/ciclolima-voz/` (plugin Swift propio), `INSTALAR-IPHONE.md` (guía para el usuario).
- `ios/`, `www/`, `node_modules/` NO se suben: el proyecto iOS se genera en cada compilación con `npx cap add ios`.

## Servicios externos (todos gratis, sin clave)
| Uso | Servicio |
|---|---|
| Mapa base claro/oscuro | OpenStreetMap estándar `tile.openstreetmap.org` (respaldo `tile.openstreetmap.fr/osmfr`) con filtro CSS `.basemap` (gris / invertido en oscuro). **No usar Esri**: sus calles de Lima están desplazadas respecto a OSM y las ciclovías/rutas "flotan". CARTO ya exige API key. |
| Capa de ciclovías | CyclOSM lite `https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm-lite/{z}/{x}/{y}.png` |
| Buscar direcciones con número | ArcGIS `findAddressCandidates` (countryCode=PER, sesgo por ubicación) |
| Buscar lugares/negocios | Photon `photon.komoot.io` |
| Buscar / dirección inversa | Nominatim |
| Rutas con datos de ciclovía | BRouter `brouter.de/brouter` (perfiles `safety`, `trekking`, y perfil propio "Máxima ciclovía" subido por POST a `/brouter/profile`) |
| Rutas con nombres de calles | OSRM bici `routing.openstreetmap.de/routed-bike` |
| Mapa ProBike (comparar) | Google My Maps embed `mid=1rkquO3tVrNzMMDcLdDl_n9JFN8jbNgms` |

**Ojo BRouter:** el perfil propio NO acepta el valor `separate` (da ParseException). Se pide `profile:allow_steps=0` en perfiles estándar. Las gradas (`highway=steps`) están prohibidas en el perfil propio.

## Funciones que ya existen
- Buscador combinado (ArcGIS + Photon + Nominatim), tocar el mapa → "Ir aquí / Salir de aquí", pines arrastrables.
- Favoritos Casa / Trabajo / Ida / Vuelta (localStorage).
- Hasta 5 rutas comparadas: tiempo, hora de llegada, % ciclovía, barra de tramos, subida, semáforos, cruces sin semáforo, gradas, tramos a pie, rampas/vías rápidas. "Recomendada" = más ciclovía sin tardar mucho más (puntaje en `plan()`).
- Tramos en el mapa: verde = ciclovía, naranja punteado = pista, morado punteado = a pie (bájate), ⚠ rojo = rampa/vía rápida (`foot=no`, `*_link`, `trunk`). Popups con enlace a Street View.
- Navegación: flecha con rumbo animada, cámara que sigue, tramo recorrido en gris, tarjeta de giro + "luego", indicador ciclovía/pista/a pie, ETA, velocidad, cronómetro, recálculo si te sales.
- Voz (speechSynthesis) en español: giros, inicio/fin de ciclovía, tramos peatonales, semáforos, cruces sin semáforo, rampas. Desbloqueo de audio en iOS con un WAV silencioso en bucle (para ignorar el modo silencio). "Modo música" desactiva ese audio para no pausar Apple Music.
- Wake Lock: la pantalla no se bloquea mientras navega. Al volver a la app se reanuda.
- Modo oscuro automático (`prefers-color-scheme`), diseño estilo Apple, hoja inferior arrastrable (3 alturas).
- Modo scooter: % batería, Wh, costo (S/ 0.72/kWh) y tabla comparando Xiaomi 6 Lite, Xiaomi 6, Xiaomi 4 Pro 2ª gen, Segway Max G2, Max G3 y Grin Smax (alquiler: 36 V/15,3 Ah ≈551 Wh, 25–35 km declarados por Grin → `real:true`, sin el factor 0,7; S/ 219,90/mes, grinlatam.com/alquiler). Consumo real = Wh / (autonomía declarada × 0.7) + 0.37 Wh por metro de subida.
- Aprendizaje (localStorage, en la app también en Preferences): `learn` velocidad real por tipo de tramo y espera media en semáforos por vehículo (ventana reciente ~50 km); `sigs` espera de cada semáforo por coordenada; `tod` factor real/calculado por franja horaria (punta mañana/día/punta tarde/noche, fin de semana aparte); `picks` tipo de ruta que eliges (suma al puntaje y etiqueta "Tu preferida"); `trips` (hasta 200, con `fLat/fLon/tLat/tLon`) → "Tu promedio en este trayecto" y destinos ⭐ frecuentes. `routeSecs(r, raw)` combina todo.
- Voz: elige la mejor voz en español instalada (Premium > Mejorada > Básica, evita Eloquence), selector de locutor y velocidad, cola de frases, lee abreviaturas ("Av." → avenida, "Jr." → jirón…), aviso "vas bien" cada ~4 min sin indicaciones.
- Grabar viaje sin navegar (`startRec/recTick/finishRec`): GPS en segundo plano, sin voz; puntos cada ≥3 m o cada 5 s detenido; filtro de saltos contra la última lectura; borrador `recDraft` cada 20 puntos (si iOS cierra la app se recupera al abrir). Al terminar `learnFromTrack`: BRouter `trekking` con ≤20 puntos de paso (`brouter(a,b,profile,alt,via)`) reconstruye las calles y se "reproduce" el viaje con `learnTick` (mismo aprendizaje que la navegación) + `updateTod`. Guarda el camino en `tracks` → en `plan()` aparece "Tu ruta habitual" (+0,25 de puntaje) si inicio y fin coinciden (±300 m).
- Copia de seguridad: exportar/importar JSON (`BACKUP_KEYS`); en la app, copia automática en Documentos tras cada viaje (Archivos → En mi iPhone → CicloLima).
- **Zonas** (`zones`): velocidad real por celda de ~220 m (`zkey` = lat/lon×500 redondeado), por vehículo y tipo de tramo (`veh|t|celda` → [m, s]). Se llena en `learnTick` (navegación y grabación). `routeSecs` recorre la ruta segmento por segmento y mezcla la velocidad de la zona con la del tipo de tramo (peso = m/1500).
- **Tu ruta habitual con tiempo medido**: `saveTrack(f,t,via,secs,veh)` guarda `secs[veh]={n,avg,best}`; también se guarda el camino real de cada navegación terminada (`trip.path`, cada ≥15 m). En `plan()` la ruta habitual lleva `measured` y `estMin` usa ese promedio real.
- **Prioridad** (`prio`: fast/bal/safe, `PRIO`): pesos de ciclovía vs. tiempo en `scoreRoutes()` (lo usan `plan()` y `reroute()`).
- **Recálculo** (`reroute`): pide en paralelo BRouter trekking/safety (+max si no es "rápido") y OSRM con `bearings` (tu rumbo); castiga +60 s las rutas que empiezan hacia atrás (`startsBackward`, >110° en los primeros 40 m) y −0,15 a OSRM sin datos de ciclovía; anuncia "Nueva ruta. Llegas a las…".
- **Consejo después del viaje** (`tripInsight`): pide rutas entre el inicio y el fin reales, las estima con lo aprendido (`routeSecs(r,true)×todFactor(inicio)`), descarta las que coinciden con tu camino (`pathCovers`≥0,75) y dice "por X habrías tardado N min menos" (botón para verla) o "tu camino fue N min más rápido".
- **Mapa que gira** (`rotOn`, `rotEnter/rotExit/rotTo`): sin librerías (leaflet-rotate es GPL). `#map.rot` = cuadrado centrado EN EL USUARIO (`D=2·hypot(w/2,h/2+rotOff)`), girado con CSS alrededor de su centro y bajado con `translateY(rotOff)` (18% de la pantalla); `followCam` con el mapa girando centra exactamente en ti. Antes giraba alrededor del centro de la pantalla y la flecha "bailaba" (video del 4-dic). `hu` = rumbo continuo (sin salto 359→0) que usan la flecha y el mapa con la misma transición CSS; cambios <2° se ignoran. Brújula suavizada: `cmpS` persigue a `cmpRaw` 30% cada 100 ms (el iPhone solo avisa cambios ≥2°). Al arrastrar vuelve al norte; "Recentrar" lo vuelve a girar.
- **Brújula**: app → `Voz.startHeading/stopHeading` + evento `heading` (CLLocationManager en `VozPlugin.swift`); web → `deviceorientation`/`webkitCompassHeading`. Rumbo: GPS si >2 m/s, si no la brújula (`compassFresh`, <4 s), si no el desplazamiento.
- **Registro de viajes** (`tlog`, `logStart/logEv/logFix/logRoute/logFinish`): GPS [ms, lat, lon, acc, vel, rumbo, alt], brújula cada 2 s, rutas con tramos/nodos/giros, eventos (`voz`, `marca`, `fuera-de-ruta`, `recalcula`, `nueva-ruta`, `sin-gps`, `app-oculta/visible`, `clima` de Open-Meteo, `consejo`). App: `Documents/registros/viaje-AAAA-MM-DD-HHMM-(navegacion|grabado).json` (últimos 30); web: últimos 3 en localStorage. Borrador `tlogDraft` cada 30 s. Botón 🚩 (`bMark`). **Nunca subir registros al repo** (son ubicaciones reales; `.gitignore`).
- **Batería del scooter (estimada)**: odómetro propio `odo[sco]` (km de cada viaje navegado o grabado, se suma en `showSummary`) + lecturas reales `battReads` [{t,pct,sco,km}] (input al planear, % al salir/llegar en el resumen, botón "Lo cargué al 100%"). `battRead()`: entre dos lecturas que bajan y ≥1 km de por medio → suma a `batt[sco]={km,pct}` (si sube = carga, no aprende). `battEst()` = última lectura − km desde entonces × %/km (`energy`). `battWhkm` reemplaza el consumo teórico desde 3 km medidos. Al navegar en scooter la voz dice batería y con cuánto llegas ("no te alcanza para volver"). La clave vieja `battNow` se migra sola. Al tocar "Ir" o "Grabar" en scooter, `askBatt(next)` abre `#battSheet`: se puede escribir el % exacto o tocar rayitas (5→90, 4→70, 3→50, 2→30, 1→10). Una lectura por rayitas (`aprox`) corrige la estimada solo si difiere >10 puntos y nunca se usa para aprender el consumo. La pantalla del Grin Smax a veces muestra la velocidad y a veces el %; no hay forma documentada de fijarla en %.
- **Grin no se puede leer**: no tiene API pública. El QR es para desbloquear con su app. Su scooter es de la empresa, con un módulo de flota; leerlo por Bluetooth (protocolo Ninebot cifrado) significaría saltar sus bloqueos, y eso no se hace. Si algún día el usuario compra un scooter propio (Xiaomi/Segway), sí se podría leer la batería por Bluetooth con un plugin Swift (CoreBluetooth) propio.
- **Ciclovías en vivo de OSM (Overpass)**: cuadros de 0,02° (`CELL`, ~2 km) guardados 7 días en localStorage `cyc:<a,b>` (fuera de la copia de seguridad). `ensureCells` pide **una zona de hasta 3×3 cuadros por pedido, de a una** (cola `cycQueue`), porque Overpass corta con 429 si llegan pedidos en paralelo. Servidores `OVERPASS`: overpass-api.de → maps.mail.ru → kumi; desde Node fallan por el User-Agent, desde el iPhone/navegador no. `refineRoute(r)`: tramos "st" a menos de 14 m de una ciclovía paralela (±30°) pasan a "cy", solo en cuadros descargados; a OSRM le arma tramos si conoce todo el camino. Se aplica en `brouter()`, `osrm()` y `plan()`, que espera 4 s a las ciclovías y, si llegan tarde, vuelve a revisar las rutas en pantalla. Mapa: zoom ≥14 → `cycVec` (canvas, tocable: nombre, tipo, fecha de edición) en vez de la capa CyclOSM. Ajustes → "Ciclovías cerca de ti" (`renderCycBox`) con botón para actualizar. `pruebas/real.js` = prueba con servicios reales.
- Fuentes de ciclovías comparadas (dic. 2026): OSM se actualiza al minuto y ya tiene, por ejemplo, Juan de Arona (oct. 2026); el dataset oficial de la Municipalidad de Lima (datosabiertos.gob.pe) es de enero de 2024, solo CSV, sin mapa; ProBike es un Google My Maps de la comunidad; Google Maps no tiene bici en Perú.
- **Limpieza del aprendizaje** (`learnTick`, tras revisar registros reales del 4-dic): usa la velocidad del GPS (`me.spd`) suavizada (`trip.ema`). Paradas sin semáforo conocido: si duran ≤20 s cuentan como demora; si son más largas no se usan (salir, comprar, semáforos que OSM no tiene; evento `parada` en el registro). Más de 15 s seguidos a <7 km/h = "a pie" (empujando), no ciclovía/pista. Antes una grabación lenta bajó la velocidad en pista de 16,1 a 14,5 km/h.
- **Recálculo sin vueltas**: `doublesBack(r)` = la ruta vuelve a <60 m de tu posición después de recorrer >150 m (+120 s y `mediaVuelta`). Las rutas OSRM revisadas con OSM (`r.runs`) restan 0,1 (no 0,3) por "gradas desconocidas": antes perdían contra rutas más lentas y con menos ciclovía.
- **Consejo** (`tripInsight(..., own)`): compara contra el tiempo estimado de TU camino a tus velocidades (`own` = ruta reconstruida de la grabación, o la candidata que coincide con tu camino), no contra el tiempo real con paradas y caminata.
- No se avisa "bájate" por un tramo peatonal de <60 m justo antes del destino.
- `segType`: `cycleway*=separate` cuenta como ciclovía (ciclovía paralela dibujada aparte en OSM).

## App iPhone (nativa)
- **Pantalla de bloqueo y Dynamic Island** (Actividad en vivo): widget `native/widget/` (SwiftUI: `CicloLimaWidget.swift`, `Info.plist`) + `NavAttributes.swift` (copia IDÉNTICA en `native/ciclolima-voz/ios/Sources/VozPlugin/`: iOS une los dos por el nombre del tipo `CicloNavAttributes`). `scripts/add-widget.rb` (gema xcodeproj) crea el target `CicloLimaWidget` (bundle `pe.ciclolima.app.widget`, iOS 16.2) y lo mete en `App.app/PlugIns`; lo corre el workflow tras `cap sync`. Plugin Voz: `liveStart/liveUpdate/liveEnd`. JS: `liveBegin/liveSync/liveFinish`, `liveState()` lee la tarjeta de giro (`navAng` → SF Symbol con `liveIcon`, `navLane`); máx. 1 actualización cada 2 s salvo indicación nueva. También al grabar (`lane:'rec'`). Info.plist: `NSSupportsLiveActivities`. Probado en Windows: `npx cap add ios && ruby scripts/add-widget.rb` (Ruby con winget).
- Reinstalar (cada 7 días): `scripts/reinstalar-iphone.ps1` (acceso directo "Reinstalar CicloLima" en el escritorio): baja el último .ipa a Descargas, revisa el servicio de Apple y el iPhone, abre Sideloadly. El usuario solo arrastra el .ipa y presiona Start (la contraseña de Apple la escribe él).
- No consultar la API de GitHub en bucle: sin token el límite es 60/hora. Para esperar una compilación, revisar la página `github.com/JLFT2735/ciclolima/releases/tag/app` (el título dice "versión N" = número de ejecución).
- Primera instalación: 2026-12-02 con Sideloadly; Sideloadly le agrega el team ID → bundle real `pe.ciclolima.app.J8FK4K32PH` (siempre igual con el mismo Apple ID, así se conservan los datos). En la PC del usuario hubo que instalar aparte `Apple.AppleMobileDeviceSupport` (winget) para que Sideloadly viera el iPhone.
- Compila GitHub Actions (`macos-latest`, Node 24 — Capacitor 9 lo exige) un `.ipa` sin firmar → Releases, tag `app`. Si falla, el error sale como anotación pública del job (se lee con la API sin token: `check-runs/{job}/annotations`). El usuario instala con Sideloadly + Apple ID gratis (caduca cada 7 días; reinstalar encima conserva los datos).
- GPS: `@capacitor-community/background-geolocation`. `setGeo('idle')` sin segundo plano; `setGeo('nav')` con `backgroundMessage` (sigue con pantalla bloqueada, `pausesLocationUpdatesAutomatically=false`).
- Voz: plugin propio `Voz` (`native/ciclolima-voz`, `speak/stop/voices`). AVAudioSession `.playback` + `.voicePrompt` + `duckOthers`: baja la música y la devuelve. NO usar `@capacitor-community/text-to-speech`: su versión 8 ignora `category` y no configura la sesión de audio.
- Datos: `store.set` escribe en localStorage y en `Preferences`; al arrancar `restoreNative()` copia Preferences → localStorage antes de `boot()`.
- Plugins se llaman con `Capacitor.registerPlugin('Nombre')` (no hay bundler).

## Limitaciones conocidas
- **La versión web** se pausa en segundo plano o con pantalla bloqueada (iOS). La app nativa no.
- App nativa con Apple ID gratis: caduca a los 7 días, máx. 3 apps, requiere Modo desarrollador. Requiere iOS 16+.
- Google Maps no tiene modo bici en Perú; no se puede usar su ruteo.
- Los datos (ciclovías, cruces, gradas) dependen de OpenStreetMap; pueden faltar cosas.

## Cómo probar
- Historial de la conversación (decisiones, problemas resueltos, pendientes): `HISTORIAL.md`.
- Laptop del trabajo (`C:\Users\jwx1447406\ciclolima`): npm apunta a un mirror interno de Huawei que no responde; usar `--registry=https://registry.npmjs.org/` en cada `npm ci`/`npm i` (sin cambiar la configuración global).
- Diseño: `node pruebas/ui.js` = capturas de inicio, rutas, batería, navegación y resumen (claro/oscuro) en `pruebas/capturas/ui-*.png`. Al planear (`body.planning`) se ocultan los favoritos y "Grabar" queda compacto; el botón Ir es fijo abajo con el tiempo; al cerrar el resumen se vuelve al inicio. En navegación la tarjeta de giro toma el color del tramo (`#ntop[data-lane]`) y hay velocímetro (`#nSpeed`).
- Pruebas en `pruebas/`: `npm i --no-save playwright@1.49.1`, luego `node scripts/build-www.mjs && node pruebas/test.js` (viaje simulado app + web, usa Edge) y `node pruebas/shots.js` (capturas reales del mapa en `pruebas/capturas/`).
- Sintaxis: extraer el `<script>` final y `node --check`.
- Playwright + Chromium: modo web con `context.setGeolocation`; modo app sirviendo `www/index.html` con un `window.Capacitor` falso (`isNativePlatform:()=>true`, `registerPlugin` devuelve mocks de Preferences/BackgroundGeolocation/Voz/Filesystem/Share) y `page.clock` para simular un viaje completo. Respuestas falsas de BRouter/OSRM/Photon/ArcGIS.
- `npx cap add ios` funciona en Windows para revisar el `Package.swift` y `packageClassList` generados (borrar `ios/` después). La compilación real solo en GitHub Actions.
- Publicar = commit + push a `main`; GitHub Pages tarda 1–2 min; la app iPhone ~10–15 min (pestaña Actions → "App iPhone").
- PC del usuario: Windows 11, Git y Node instalados con winget (2026-12). Repo en `C:\Users\Jose Luis\ciclolima`.
