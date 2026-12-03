# CicloLima — contexto del proyecto

App web (PWA) para navegar en bicicleta o scooter por las **ciclovías de Lima**, con voz en español.
Dueño: Jose Luis (JLFT2735). Usa **iPhone**. Vive en Av. Costanera, San Miguel; trabaja en Huawei, Calle Las Begonias 415, San Isidro.

- Repo: https://github.com/JLFT2735/ciclolima
- En vivo: https://jlft2735.github.io/ciclolima/ (GitHub Pages, rama `main`, raíz)
- Se instala en el iPhone desde Safari → Compartir → "Agregar a pantalla de inicio".
- Responder y escribir la interfaz **en español**. El usuario prefiere pasos simples y que se pruebe todo antes de entregar.

## Archivos
- `index.html` — toda la app (HTML + CSS + JS en un solo archivo, ~1000 líneas). Sin build.
- `manifest.json`, `icon-192.png`, `icon-512.png` — PWA.
- Librería: Leaflet 1.9.4 desde cdnjs. Nada más.

## Servicios externos (todos gratis, sin clave)
| Uso | Servicio |
|---|---|
| Mapa base claro/oscuro | Esri `Canvas/World_Light_Gray_Base` / `World_Dark_Gray_Base` (+ `_Reference`) |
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
- Modo scooter: % batería, Wh, costo (S/ 0.72/kWh) y tabla comparando Xiaomi 6 Lite, Xiaomi 6, Xiaomi 4 Pro 2ª gen, Segway Max G2, Max G3. Consumo real = Wh / (autonomía declarada × 0.7) + 0.37 Wh por metro de subida.
- Aprendizaje (localStorage `learn`): velocidad real por tipo de tramo (ciclovía / pista / a pie) y espera en semáforos, separado por vehículo. `routeSecs()` usa eso para estimar tiempos. Historial de viajes en `trips`.

## Limitaciones conocidas
- **iOS pausa la web app** en segundo plano o con pantalla bloqueada: no sigue el GPS ni habla. Para eso hace falta app nativa.
- Google Maps no tiene modo bici en Perú; no se puede usar su ruteo.
- Los datos (ciclovías, cruces, gradas) dependen de OpenStreetMap; pueden faltar cosas.

## Próximo paso pendiente (lo que el usuario pidió)
Que funcione **con la pantalla bloqueada / en segundo plano, gratis**. Plan propuesto:
1. Envolver la app con **Capacitor** (iOS), reutilizando `index.html`.
2. Plugins: `@capacitor-community/background-geolocation` (GPS en segundo plano) y `@capacitor-community/text-to-speech` (voz nativa). Activar Background Modes: Location updates + Audio en `Info.plist`.
3. Compilar en **GitHub Actions (macOS runner, gratis en repo público)** un `.ipa` sin firmar (`CODE_SIGNING_ALLOWED=NO`).
4. Instalar desde **Windows con Sideloadly** usando Apple ID gratis. Límite: caduca cada 7 días (reinstalar), máx. 3 apps, activar Modo desarrollador en el iPhone.
Pendiente confirmar con el usuario: que tiene PC con Windows y que acepta reinstalar semanalmente.

## Cómo probar
- Sintaxis: extraer el `<script>` final y `node --check`.
- Se probó con Playwright + Chrome headless simulando GPS (`context.set_geolocation`) y respuestas falsas de BRouter/OSRM/Photon/ArcGIS.
- Publicar = commit + push a `main`; GitHub Pages tarda 1–2 min.
