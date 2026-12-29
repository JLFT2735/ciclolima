# Historial del proyecto CicloLima (2–4 de diciembre de 2026)

Resumen de la conversación con Claude Code en la PC de casa (Windows 11), para seguir trabajando en otra laptop.
Léelo junto con `CLAUDE.md`, que tiene la referencia técnica completa y actualizada.

> **Para Claude en la otra laptop:** responde siempre en **español**, con pasos simples y numerados. El usuario (Jose Luis, GitHub JLFT2735) no es programador, usa iPhone y quiere que todo se **pruebe antes de entregarlo**. Las contraseñas de Apple y GitHub las escribe él; nunca se las pidas.

---

## 1. Qué se pidió

1. Convertir la web app CicloLima (PWA en GitHub Pages) en una **app de iPhone de verdad, gratis**, que funcione **con la pantalla bloqueada y audífonos** (GPS y voz en segundo plano). Sin pagar los 99 USD de Apple.
2. **Mejorar la voz** del locutor.
3. Que **aprenda de cada viaje** (velocidad, tiempos promedio, semáforos…): mientras más se use, más personalizada.
4. Después, durante la conversación:
   - Agregar el scooter **Grin Smax**.
   - Corregir el mapa: las ciclovías "salían volando", fuera de las calles.
   - Un botón para **grabar un viaje sin navegar** y que aprenda igual, más otros usos de esas grabaciones.
   - Que **lo aprendido no se pierda** al reinstalar cada 7 días.
   - Que la reinstalación semanal sea **lo más rápida posible**.

## 2. Qué se hizo (en orden)

### a) App iPhone con Capacitor 9
- El mismo `index.html` sirve para la web y para la app; detecta `NATIVE`.
- **GitHub Actions** (`.github/workflows/ios.yml`, Mac en la nube, gratis en repo público) compila un `.ipa` sin firmar y lo publica en **Releases → tag `app`**: https://github.com/JLFT2735/ciclolima/releases/tag/app
- El proyecto `ios/` **no se sube**: se genera en cada compilación (`npx cap add ios` + `scripts/ios-setup.sh`, que pone los permisos, el segundo plano location+audio y el ícono).
- Plugins: `@capacitor-community/background-geolocation` (GPS en segundo plano), `@capacitor/preferences`, `filesystem`, `share`, y un **plugin de voz propio en Swift** (`native/ciclolima-voz`).
- Por qué un plugin de voz propio: `@capacitor-community/text-to-speech` v8 ignora la opción `category` y no configura la sesión de audio. El propio usa `.playback` + `.voicePrompt` + `duckOthers`, así **baja la música mientras habla** y luego la devuelve.

### b) Voz mejorada
- Elige sola la mejor voz en español instalada (Premium > Mejorada > Básica; evita las voces "Eloquence").
- Selector de locutor y de velocidad (Pausada / Normal / Rápida).
- Cola de frases, para que no se corten entre sí.
- Lee abreviaturas: "Av." → avenida, "Jr." → jirón, "Psje." → pasaje…
- Aviso "vas bien" cada ~4 min en tramos largos sin giros.
- Apple **no deja usar la voz de Siri** en otras apps. Al usuario se le recomendó descargar *Paulina (Mejorada)* en Ajustes → Accesibilidad → Contenido leído → Voces.

### c) Aprendizaje personalizado
- Velocidad real por tipo de tramo (ciclovía / pista / a pie). Lo reciente pesa más.
- Espera en **cada semáforo** por separado (`sigs`).
- Factor por **franja horaria** (punta mañana / día / punta tarde / noche, fin de semana aparte) (`tod`).
- **Promedio por trayecto** ("Tu promedio en este trayecto: 31 min · mejor 27").
- Tipo de ruta preferida ("Tu preferida") y destinos ⭐ frecuentes.

### d) Datos que no se pierden
- Se guarda en localStorage **y** en Preferences (almacenamiento nativo del iPhone).
- Copia automática en Archivos → En mi iPhone → CicloLima después de cada viaje.
- Botón **Guardar copia / Restaurar** (JSON). Sirve para iCloud Drive y para pasar los datos de la web a la app.

### e) Instalación en el iPhone (2 de diciembre)
- En la PC se instalaron con winget: Git, Node.js 26, iTunes y Sideloadly. Sideloadly se bajó de sideloadly.io porque el hash de winget estaba desactualizado; su instalador no tiene firma digital.
- Problema "no device detected": faltaba **Apple Mobile Device Support** → `winget install Apple.AppleMobileDeviceSupport`.
- Primera compilación fallida: Capacitor 9 exige **Node 24** en el workflow. Corregido.
- Sideloadly le agrega el team ID al identificador: el bundle real es `pe.ciclolima.app.J8FK4K32PH`. Con el mismo Apple ID **siempre es igual**, así que reinstalar encima **conserva los datos**.
- La app funcionó en el iPhone.

### f) Mapa corregido + Grin Smax (3 de diciembre)
- **Las ciclovías "volaban"** porque el mapa base de **Esri tiene las calles de Lima desplazadas** respecto a OpenStreetMap, que es de donde salen las ciclovías y las rutas. Se cambió a **OpenStreetMap estándar** con filtro CSS gris (claro / invertido en oscuro), con respaldo `tile.openstreetmap.fr/osmfr`. CARTO no sirve porque ahora pide API key.
- **Grin Smax** (datos oficiales de grinlatam.com/alquiler): 36 V / 15,3 Ah ≈ 551 Wh, 25–35 km declarados por Grin (se usa 30 km como autonomía real, `real:true`), alquiler desde S/ 219,90 al mes. La misma página también dice "desde S/ 329,90"; está pendiente que el usuario confirme cuánto paga.

### g) Grabar viaje sin navegar + "Tu ruta habitual" (3 de diciembre)
- Botón **● Grabar viaje sin navegar**: graba en silencio, también con la pantalla bloqueada. Al terminar, BRouter reconstruye las calles con hasta 20 puntos de paso y la app "reproduce" el viaje con el mismo aprendizaje de la navegación.
- Si iOS cierra la app a mitad de la grabación, se recupera del borrador (`recDraft`).
- El camino queda guardado (`tracks`). Al planear el mismo trayecto aparece **"Tu ruta habitual"**, con indicaciones y prioridad en la recomendación.
- Script de reinstalación rápida `scripts/reinstalar-iphone.ps1` y acceso directo **"Reinstalar CicloLima"** en el escritorio de la PC de casa.

### h) Preguntas que se respondieron
- **¿Se pierde lo aprendido al reinstalar?** No, si se instala **encima**, sin borrar la app, y con el **mismo Apple ID**. Tampoco se pierde si pasa la fecha de vencimiento.
- **¿Por qué cada 7 días?** El certificado de un Apple ID gratis dura 7 días; es una regla de Apple. Con la cuenta de desarrollador (99 USD al año) dura un año.
- **¿Se puede "hackear"?**
  - Opciones seguras: Auto refresh de Sideloadly (solo por WiFi, con la PC prendida) o **SideStore** (renueva desde el iPhone, también por datos móviles).
  - TrollStore solo funciona hasta iOS 17.0.
  - **No** se recomiendan los "certificados" pagados ni el jailbreak.

### i) Laptop del trabajo: app más inteligente + registro de viajes (4 de diciembre)
El usuario usó la app 2 días y reportó:
- "Grabar sin navegar" no se sentía más inteligente.
- A veces no reconoce bien las ciclovías.
- Al irse por otra ruta, el recálculo lo redirigía mal (lo devolvía a la ruta original).
- En navegación el mapa "se quedaba quieto" y no giraba con el rumbo.
- Pidió un consejo al terminar ("si hubieras ido por X ahorrabas 10 min"), que aprenda que por cierta pista va más rápido, usar los sensores, logs para revisar fallas y leer la batería del Grin.

Qué se hizo (detalle técnico en CLAUDE.md):
1. **Registro detallado de cada viaje** + botón 🚩 para marcar problemas. Se comparte desde Ajustes → Registro de viajes y se le pasa a Claude.
2. **Mapa que gira con tu rumbo** (botón 🧭) y **brújula del iPhone** (nueva en el plugin Swift) para cuando vas lento o detenido.
3. **Recálculo nuevo**: varias rutas en paralelo, respeta hacia dónde vas (sin media vuelta), elige con tus tiempos reales.
4. **Aprendizaje por zonas** (~220 m) + tu camino real con su **tiempo medido** como "Tu ruta habitual" (también desde la navegación, no solo desde la grabación).
5. **Consejo después del viaje** (en pantalla y por voz).
6. **Qué priorizar**: ⚡ Llegar rápido / ⚖ Equilibrado / 🛡 Más ciclovía.
7. **Batería del scooter**: escribes el % antes de salir y cada ruta dice "llegas con ~X%". Al llegar escribes el % final y la app aprende el consumo real. **Grin no tiene API pública**: el QR es para desbloquear con su app y no da acceso a la batería.
8. Ciclovías: `cycleway=separate` ahora cuenta como ciclovía.
9. Versión 6 instalada desde la laptop del trabajo, que ya tiene Sideloadly y Apple Mobile Device Support. El bundle es el mismo (`pe.ciclolima.app.J8FK4K32PH`), así que se conservaron los datos. Vence alrededor del 11 de diciembre.
11. **Pregunta de batería al empezar** cada viaje en scooter (versión 8, instalada). Acepta % exacto o rayitas.
12. **Ciclovías más actualizadas**: la app ahora lee las ciclovías de OpenStreetMap en vivo, revisa cada ruta, las dibuja en el mapa y muestra en Ajustes las que hay cerca. Con datos reales, las rutas directas pasaron de "sin datos" a 15–17% de ciclovía. Los servidores de Overpass estaban saturados ese día; por eso hay espera, una zona por vez y revisión tardía.
10. **Batería estimada automática** (pedido: "conéctate al scooter"). Grin no permite leer la batería, así que la app lleva su propio odómetro (aprende navegando y grabando) y descuenta lo recorrido. Cada vez que el usuario escribe el % real, aprende el consumo. Tiene botón "Lo cargué al 100%" y la voz dice con cuánto llegas. Según grinlatam.com los planes ahora son "desde S/ 149,90".
- En esta laptop se instaló Node 26 con winget. npm necesita `--registry=https://registry.npmjs.org/`.

### j) Revisión de los primeros 4 registros reales (4 de diciembre, PC de casa)
2 grabados y 2 navegados en el Grin (el más largo: oficina → casa, 7,3 km en 28,5 min; la app calculó 31).
Qué se encontró y se corrigió:
1. **El recálculo te mandaba de regreso:** te saliste de la ruta 4 veces, siempre por decisión propia. En la 2.ª eligió una ruta que bajaba 200 m y volvía por la calle paralela ("gira fuerte a la izquierda"), aunque había otra 7 min más rápida y con más ciclovía. Ahora detecta esas vueltas y las castiga, y ya no castiga tanto a las rutas de OSRM revisadas con OSM.
2. **El aprendizaje se ensuciaba:** las paradas largas (esperar al salir, semáforos que el mapa no conoce) y los tramos caminando con el scooter contaban como "velocidad en pista". Por eso bajó de 16,1 a 14,5 km/h tras la grabación lenta. Ahora no se cuentan.
3. **Consejo falso:** tras la grabación lenta dijo "habrías tardado 5 min menos" porque comparaba con el tiempo real, que incluía paradas y caminata. Ahora compara tu camino contra las otras rutas a tu velocidad normal.
4. Ya no dice "bájate y camina" cuando faltan 25 m para llegar.
- Batería: en los 3 últimos viajes no se escribió el % real (todo fue estimado). Para que aprenda el consumo, hay que escribir el % al salir o al llegar.
- La brújula salta mucho cuando el iPhone está en el bolsillo; no afecta la voz.

### k) Mapa estable, pantalla de bloqueo, Dynamic Island y rediseño (4 de diciembre, PC de casa)
- **El mapa "temblaba"** (video del usuario): giraba alrededor del centro de la pantalla y no alrededor de la flecha, así que la flecha se movía a los lados; además seguía cada salto de la brújula. Ahora gira alrededor de ti y la brújula está suavizada. En la prueba, la flecha se queda quieta (se mueve 0,5 px).
- **Pantalla de bloqueo y Dynamic Island** (Actividad en vivo): próximo giro, distancia, hora de llegada, ciclovía/pista y batería. Necesitó un widget nuevo dentro de la app (se agrega solo al compilar). Si iOS lo pide: Ajustes → CicloLima → Actividades en vivo → activado.
- **Rediseño:** favoritos con íconos de color, botón Ir grande y fijo con el tiempo, modo oscuro con capas, tarjeta de giro verde/ámbar/morada según el tramo, velocímetro, hoja de batería con rayitas en una fila, iconos propios (sin emojis) en navegación.
- **Javier Prado:** en OpenStreetMap, la ciclovía del centro de **Javier Prado Oeste** (de Salaverry al golf) está bien y la app la marca como ciclovía. **Javier Prado Este** no tiene ninguna ciclovía en OSM. Falta que el usuario diga en qué tramo exacto la vio mal (o que marque 🚩 ahí).
- El video de esa noche era en la Costa Verde (Circuito de Playas), no en Javier Prado.

## 3. Pendiente (lo último que quedó abierto)

0. Revisar los próximos registros: si el recálculo ya no te regresa, si el consejo tiene sentido y si la pantalla de bloqueo / Dynamic Island funcionan (evento `pantalla-bloqueo` en el registro). Todavía no se usó el botón 🚩.
0b. Javier Prado: preguntar en qué tramo exacto ve la ciclovía como pista.

1. **SideStore**: el usuario preguntó por la renovación por datos móviles. Se le explicó SideStore y se le pidió **su versión de iOS** y conectar el iPhone para configurarlo. Todavía no respondió.
2. **Aviso de vencimiento** (ofrecido, sin confirmar): mostrar en la app "Vence el martes 9 a las 11:35 p. m. · faltan 3 días", leyendo `embedded.mobileprovision` → `ExpirationDate` desde el plugin Swift, y enviar una notificación local un día antes (haría falta `@capacitor/local-notifications`).
3. Probar en la calle y confirmar con el usuario: voz con la pantalla bloqueada, música que baja, grabación sin navegar.
4. Confirmar el precio del Grin que paga el usuario.
5. Versión 5 compilada (`cb92d4b`). Falta saber si el usuario ya la instaló.

## 4. Preparar la otra laptop

```powershell
winget install Git.Git OpenJS.NodeJS.LTS      # luego cerrar y abrir VS Code
git clone https://github.com/JLFT2735/ciclolima.git
cd ciclolima
npm ci
node scripts/build-www.mjs
```

- **Subir cambios:** `git push` abre la ventana de inicio de sesión de GitHub la primera vez. Si Claude no puede mostrarla, el usuario ejecuta `git push` en el terminal de VS Code.
- **Pruebas:**
  1. `npm i --no-save playwright@1.49.1`
  2. `node pruebas/test.js`: simula viajes completos en modo app (plugins falsos) y en modo web. Usa Microsoft Edge (`channel: 'msedge'`) para no descargar Chromium.
  3. `node pruebas/shots.js`: capturas reales del mapa.
- **Para instalar en el iPhone desde esta laptop:** iTunes (la versión de la web de Apple), `winget install Apple.AppleMobileDeviceSupport` y Sideloadly (sideloadly.io). Usar **el mismo Apple ID** para que se conserven los datos. El script `scripts/reinstalar-iphone.ps1` funciona igual: crear un acceso directo apuntando a la nueva ruta del repo.
- **No consultar la API de GitHub en bucle** (sin token el límite es 60 por hora). Para esperar una compilación, revisar la página de Releases: el título dice "versión N".

## 5. Memoria de Claude (de la PC de casa)

Estas notas estaban en la memoria local de Claude Code. En la otra laptop no existen hasta que se vuelvan a guardar:

- **Usuario:** español siempre (lo pidió explícitamente); pasos simples; probar antes de entregar; acepta que se le instalen herramientas con winget; las credenciales las escribe él.
- **Reinstalar CicloLima** (cuando diga "reinstala CicloLima" o que la app no abre):
  1. Ejecutar `scripts/reinstalar-iphone.ps1`.
  2. El usuario arrastra el `.ipa` a Sideloadly y presiona Start.
  3. Recordarle que **no borre la app** antes de reinstalar.
- **Problemas ya resueltos:** "no device detected" → Apple Mobile Device Support; el winget de Sideloadly falla por el hash → bajarlo de la web.

## 6. Commits principales

| Commit | Qué |
|---|---|
| `94ca061` | App iPhone con Capacitor, GPS y voz en segundo plano, voz y aprendizaje mejorados |
| `2a4110c`, `9b9afb4` | Workflow: el error sale como anotación; Node 24 |
| `09b5ff7` | Mapa OpenStreetMap (Esri estaba desplazado) + Grin Smax |
| `cb92d4b` | Grabar viaje sin navegar, "Tu ruta habitual", script de reinstalación |

## l) Ajustes aparte y más interacción (4-dic-2026)
- El usuario sintió el panel sobrecargado (locutor, ciclovías cerca, registros…). Todo eso pasó a una pantalla **Ajustes** (botón en la esquina superior izquierda) con secciones: Voz y sonido, Vehículo y rutas, Mis viajes, Ciclovías cerca de ti, Registros, Copia de seguridad, ProBike, y una tarjeta "Lo que aprendí de ti".
- Panel principal más limpio + fila **Recientes** para volver a un destino con un toque.
- Interruptores tipo iPhone, subpáginas que deslizan (gesto para volver), botones que se hunden al tocar, rutas que aparecen con animación.

## m) Búsqueda de rutas más rápida y cámara como Google Maps (5-dic-2026)
- "Se demora mucho": medido, BRouter/OSRM responden en 1–1,5 s pero la app esperaba al más lento y hasta 4 s más a las ciclovías de Overpass. Ahora las rutas salen apenas llegan (~1 s) y las demás se suman.
- Video de Google Maps: al elegir destino la cámara vuela y encuadra toda la ruta, con globos de tiempo. Implementado con `flyToBounds`, globos tocables, pin que cae y tarjetas de carga.

## n) Viaje real: cierre, GPS, ruta de vuelta y ciclovías (6-dic-2026)
- Tres registros: (1) la app se cerró a los 11 min y se perdió el viaje; (2) segunda mitad; (3) vuelta con 28 recálculos, muchos con media vuelta, aunque la vuelta fue 96% por el camino de la ida.
- Arreglos: continuar el viaje tras un cierre, GPS que se reinicia solo, recálculo que no insiste, aprendizaje por calles y por gusto. La causa exacta del cierre no se sabe (haría falta el informe de iOS: Ajustes → Privacidad → Análisis → Datos de análisis).
- Ciclovías: lo que decía la app coincide ~94% con OSM, así que parte de los errores pueden ser del mapa. Se agregó corregir tocando el cartel. El usuario pidió revisar todo Lima con Street View: no se hizo (términos de Google). Se cruzó OSM con la lista oficial por nombre de calle: "no aparece" puede ser solo otro nombre.

## ñ) Base propia de ciclovías con fotos de la calle (6-dic-2026)
- Se cruzaron las ciclovías de OSM (~422 km) con Mapillary: primero las bicicletas pintadas y señales que detecta solo; luego se miraron fotos de los tramos sin marca, en dos rondas (la segunda, 375 tramos con hasta 3 fotos).
- Resultado: 278 km confirmados (173 por marca + 105 por foto), 4,4 km donde en la foto de frente no se ve ciclovía, 45 km donde las fotos no permiten saberlo y 94 km sin foto útil. No se miraron una por una todas las fotos de Lima (~471 000).
- En la zona del usuario: 94 km de 111 confirmados.
- La app muestra «Posible ciclovía» en lo no confirmado y agrega 3 tramos que OSM no tiene (Avenida del Río y dos en La Molina).

## o) Mapa nuevo, íconos tipo Apple, giro suave y registros (15-dic-2026)
- Registros del 10 y 11-dic: el giro "brusco" venía de la brújula saltando 30–60° estando quieto y de la animación CSS que se reiniciaba con cada lectura. Ahora el rumbo se anima con un resorte suave (requestAnimationFrame) y, navegando o grabando, la brújula solo manda si lleva 2,5 s estable y no hay rumbo del GPS reciente.
- La grabación no se terminaba al llegar: el viaje del 11-dic 08:20 sumó 7,5 min quieto en el trabajo. Ahora se corta el final quieto (más de 1 min) y termina sola tras 4 min quieto cerca de Casa/Trabajo (15 min en otro lugar). Se descartan saltos de GPS imposibles (más de 50 km/h).
- Mapa base: OpenFreeMap vectorial (MapLibre GL) con estilo claro y oscuro; si falla, vuelve a OSM en gris. CARTO se descartó porque pide clave. La capa de ciclovías ahora es verde suave.
- Íconos SVG de línea al estilo SF Symbols en lugar de emojis (búsqueda, ajustes, rutas, chips, carteles, avisos); pines y flecha de posición nuevos; ruta con sombra y borde blanco.

## p) App más inteligente con tus datos (15-dic-2026)
- La app ya aprendía mucho (velocidad por tipo de calle, semáforos, hora del día, calles, ruta habitual, batería), pero casi no se notaba. Ahora lo usa por adelantado:
- **Sugerencia al abrir**: "¿Vas a Trabajo? Sueles ir a esta hora · ~32 min · llegas 8:37". Cada viaje guardado vota por su destino según la hora, el tipo de día, desde dónde saliste y lo reciente que es. Sin historial: de lunes a viernes, en la mañana de Casa al Trabajo y en la tarde de vuelta. El tiempo es la mediana de tus viajes reales a esa hora.
- **Graba sola**: con la app abierta, si vas a 9–40 km/h unos 40 s y te alejaste 150 m, empieza a grabar (cuenta desde que empezaste a moverte). Si la media pasa de 24 km/h (auto o bus), no se usa para aprender. Se apaga en Ajustes → Lo que aprendió.
- **Tus costumbres** en Lo que aprendió: a qué hora sales y cuánto tardas en la ida y la vuelta, tu mejor tiempo, si vas más rápido que antes y los km de los últimos 7 días.

## q) Asistente de voz con Apple Intelligence y logo nuevo (15-dic-2026)
- iPhone 17 Pro → se usa el modelo de Apple Intelligence que corre dentro del iPhone (FoundationModels, iOS 26): gratis, sin internet y sin enviar datos. Código nativo en `native/ciclolima-voz/ios/Sources/VozPlugin/Escucha.swift` (micrófono + reconocimiento de voz en el iPhone + modelo). El workflow elige el Xcode 26 más nuevo y anota la versión.
- **Comandos de voz** (botón de micrófono al navegar, al grabar y en el mapa): primero frases fijas («¿cuánto me falta?», «llévame a casa/al trabajo», «silencio», «repite», «termina el viaje», «graba el viaje», «vamos»); lo demás lo interpreta Apple Intelligence (ir a un lugar, buscar, preguntas).
- **Modo desarrollador** (Ajustes → Asistente de voz): «aquí hay ciclovía» … «aquí no hay ciclovía» marca el tramo en «Mi mapa» (igual que tocar el cartel); «aquí hay / no hay semáforo» se guarda en `semMio` y se agrega o quita en las rutas.
- **Comentario del viaje** al llegar, escrito por Apple Intelligence solo con tus datos (tiempo, distancia, velocidad, tiempo detenido, tu tiempo de siempre).
- **Búsqueda con lenguaje normal**: «un café en el camino al trabajo» → busca «café» ordenado por cercanía a tu ruta.
- Al empezar a grabar sola, la app lo dice en voz alta; durante la grabación también hay micrófono.
- Logo nuevo minimalista: bici de línea blanca sobre verde, el eje delantero es un punto lima de «estás aquí». Fuente en `icon.svg`; `icon-1024.png` para el iPhone.
- **Siri con AirPods** (el usuario va con el iPhone guardado): atajos de Siri en `native/siri/CicloSiri.swift` (target App, lo agrega `scripts/add-widget.rb`). «Oye Siri, hablar con CicloLima» → Siri pregunta «¿Qué necesitas?» → pasa por el mismo asistente; directos: «CicloLima cuánto me falta / aquí hay ciclovía / aquí no hay ciclovía / aquí hay semáforo». La respuesta la dice Siri (no la voz de la app). Puente: aviso "CicloSiri" → VozPlugin → evento "siri" → `siriReply`.

## r) Registros del 15 y 16-dic y mejoras pedidas (16-dic-2026)
- **Micrófono**: el registro del 15-dic dice dos veces «No se pudo usar el micrófono», sin la causa. `Escucha.swift` ahora hace 4 intentos con un `AVAudioEngine` nuevo cada vez (los 2 últimos con el micrófono del iPhone, no el de los AirPods), la voz no suelta ni cambia la sesión de audio mientras escucha, y si falla queda `mic-falla` con el detalle de cada intento. Falta comprobarlo en el iPhone.
- **Hora de llegada**: el 16-dic dijo 43 min y fueron 30. `estMin` usaba un promedio que un día lento inflaba; ahora `planSecs` usa la mediana de tus tiempos reales (`tracks[].secs[veh].hist`), `tod` también es una mediana (`l`), y en marcha `secsLeft` se corrige con tu ritmo del día (`pace`).
- **Al llegar**: terminó a ~70 m del punto del mapa, por otra calle, y recalculó 2 veces (una con media vuelta). A menos de 150 m ya no recalcula: dice dónde queda. `llegadas` aprende dónde terminas de verdad (2 llegadas a menos de 35 m entre sí) y la ruta va hasta ahí (`arriveFor`).
- **Voz**: hora sin «a. m.», «scooter» en vez de «bici», aviso corto de rampa donde ya pasaste 3 veces, no anuncia semáforos que ya cruzaste 5 veces (los cruces sin semáforo sí), no acumula avisos viejos.
- **Tarjeta de ruta**: minutos, km, hora de llegada, ciclovía, con cuánta batería llegas y por qué la recomienda (`whyRec`). Wh y soles quedaron solo en «Comparar scooters».
- **Salir más tarde** (`depAt`, `depBar`): Ahora / 15 min / 30 min / 1 h / hora a mano; avisa si a otra hora tardas menos, solo si ya lo aprendió (`tod`).
- **Estacionamiento** (`findPark`, Photon `/reverse` con `osm_tag`; Overpass daba 502): malls, tiendas, oficinas, hospitales… primero bicis, luego motos, luego autos. No se usa en Casa ni Trabajo. Los datos son de OpenStreetMap: no dicen si aceptan scooters ni si por dentro hay gradas.
- **Gradas**: en scooter no se ofrecen rutas con gradas si hay otra sin gradas.
- **Batería** (`battLog`): registro de salida, llegada y lo calculado en cada viaje (Ajustes → Vehículo), editable después. `battLearn` descarta datos no creíbles (cargas a medias) y `battWhkm` quita viajes raros. Por voz: «batería 64», «¿cuánta batería me queda?».
- **Registro de toda la app** (modo desarrollador → Registro de viajes): `appLog`/`appSnapshot`: errores, red por servidor, mapa, giro y brújula, fotos, rutas con puntajes, estacionamientos, batería, voz y toques. No se envía solo. Tiene ubicaciones: nunca subirlo al repo.
- Pruebas: `pruebas/mejoras.js` (solo esas: `node pruebas/test.js mejoras`).

## s) Primer registro de toda la app (21-dic-2026)
- Viajes del 16 al 18-dic. 49 recálculos en 3 viajes y horas de llegada que se iban corriendo (ida a un mall: 8:07 → 8:44).
- **Tiempos**: las rutas de OSRM («directas») no traen semáforos y parecían mucho más rápidas. `routeSecs` suma semáforos por km (`sigDensity`) y las calles sin datos tuyos van 10% más lentas. El ritmo del día (`pace`, `paceK`) ahora se conserva al recalcular; antes volvía a cero cada vez.
- **Modo libre** (`trip.libre`): si ignoras 3 recálculos seguidos lo dice una vez y calla los giros; sigue con llegada, rampas y cruces sin semáforo. Termina al seguir la ruta 400 m.
- **Voz**: estaba elegida la Paulina básica con la mejorada instalada; ahora se cambia sola. Sin «mantente en…» repetidos en la misma calle ni «sigue recto»; «km/h» se lee completo.
- **Recentrar**: 33 toques en el registro. Se centra solo a los 8 s y al encender la pantalla.
- **Micrófono**: funcionó, pero oyó «O ciclovía» (se perdió el comienzo). Ahora suena un tono y dice «Habla ahora» cuando ya está abierto; si la frase llega cortada, pregunta «¿Hay o no hay?». Falta probarlo en el iPhone.
- **Batería**: nunca se escribía la de llegada. Si al volver a salir desde el mismo punto marca menos, se toma como la llegada (`bateria-llegada-deducida`). Botón «Está cargado al 100%». Medido: 24% en 8,3 km y 24% en 8,45 km.
- **Sugerencia**: botón «solo grabar» (es lo que hace en casi todos sus viajes al trabajo).
- **Lugares grandes** (`BIGPLACE`): terminar a menos de 450 m cuenta como llegada, y donde estacionaste una vez vale más que el centro del estacionamiento en el mapa.
- **Overpass** falló 47 veces (502/504): tras fallar todos los servidores espera 5–20 min.

## t) Puente con gradas camino al Jockey (21-dic-2026)
- El 16-dic, al recalcular a las 20:19, ganó una ruta de OSRM que cruza Javier Prado por el **puente peatonal** (OSM: `highway=steps` a los dos lados, ways 294906368 y 316318398). OSRM la marcaba como «cycling», sin avisar, y la app solo descartaba rutas con gradas que BRouter conocía. En el registro: 4 min detenido con mucho movimiento del teléfono (cargando el scooter).
- **`gradas.json`**: las 6806 escaleras de Lima en OSM (se rehace con `node scripts/gradas.mjs`; `build-www.mjs` la copia). `applyGradas` (dentro de `refineRoute`) revisa cada ruta, también las de OSRM: una escalera cuenta solo si la ruta pasa por todos sus nodos a menos de 3 m (con 7 m salían falsas: escaleras eléctricas junto a un pasillo, gradas al lado de la vereda). Probado con las rutas reales: detecta el puente, BRouter sale sin gradas.
- Con scooter, en el plan y al recalcular, las rutas con gradas se quitan si hay otra sin gradas (al recalcular, antes que las medias vueltas: mejor volver que cargar el scooter). Si todas tienen, la tarjeta dice «Tiene gradas», el mapa las marca y en marcha avisa «en 100 metros hay gradas. Tendrás que cargar el scooter».
- **Voz** (en cualquier modo, es seguridad): «aquí hay gradas / escaleras / puente con gradas» y «aquí no hay gradas» (`gradasMio`, va en el respaldo). Lo tuyo manda sobre OSM.
- Pruebas: `pruebas/gradas.js` (`node pruebas/test.js gradasT`).

## u) Apple Watch (21-dic-2026)
- Pedido: usar los sensores del Apple Watch Series 11 para saber qué estás haciendo, y poder decir desde el reloj si hay o no ciclovía.
- **App del reloj** (`native/watch/CicloLimaWatch.swift`, SwiftUI, watchOS 10+): giro, distancia, llegada; vibra distinto a la izquierda y a la derecha; botones «Aquí SÍ / NO hay ciclovía» (el principal es lo contrario de lo que dice el mapa y responde al doble toque) y «Hay gradas».
- **Sensores**, resumen cada 5 s al iPhone: muñeca (vibración del piso, giro del brazo, posición), barómetro (sube/baja), pasos y pisos, actividad (bici / caminando / quieto) y pulso con un entrenamiento de ciclismo si Salud lo permite (si no, sesión extendida para seguir con la muñeca baja). Van al registro del viaje (`tlog.reloj`) y al de la app (`reloj`, cada 30 s).
- Si con scooter subes o bajas ≥3 m (o 1 piso) con ≥12 pasos en ~20 s sin avanzar, pregunta en el reloj «¿Subiste gradas aquí?»; «Sí» → `gradasMio`.
- Puente: `Reloj.swift` (WatchConnectivity) en VozPlugin, `watchSend` / `watchStatus`, evento `reloj`. Las marcas del reloj usan `voiceFix` / `markGradas` y no piden modo desarrollador.
- Compilación: `add-widget.rb` agrega el target `CicloLimaWatch` (bundle `pe.ciclolima.app.watchkitapp`) en `App.app/Watch`; el workflow ya no fuerza `-sdk iphoneos`. Sin probar en el reloj real: Sideloadly con Apple ID gratis usa un ID de app más y Salud puede no tener permiso (el pulso sería lo único que falta).

## v) Apple Watch sin pagar + registro del 22-dic (22-dic-2026)
- Sideloadly con Apple ID gratis quita la app del reloj («Watch apps are currently supported for paid developer accounts only»); SideStore falla igual (issue #1830). Impactor, iloader y xtool no dicen nada del reloj. La app del reloj (u) queda para una cuenta pagada.
- **Notificaciones** (`Reloj.swift`): si la app del reloj no está instalada, `watchSend` se convierte en notificaciones locales (giro con su texto, aviso de gradas, «en viaje» con los botones al bloquear el iPhone). Categoría `ciclo` con acciones `cy` / `st` / `gradas` → misma `marca` que la app del reloj. Con la app abierta en pantalla no se muestran.
- **Atajos + ntfy.sh**: Ajustes → Apple Watch da 3 enlaces `https://ntfy.sh/<tema>/publish?message=cy|st|gradas` (tema al azar, `relojTema`, va en el respaldo). Durante el viaje `atajoPoll` pide `/json?poll=1&since=` cada 4 s (ntfy.sh manda CORS `*`). La confirmación va como notificación.
- **Salud** (`Salud.swift`, `saludPermiso` / `salud`): al terminar cada viaje se guarda el recorrido (cada 5 s, solo en el iPhone, `saludPend`); cuando Salud tiene datos del reloj (hasta 6 h) se cruzan: pisos subidos a >150 m de la salida y la llegada con velocidad mediana ≤2,2 m/s → `markGradas(...,'salud')`. Resumen (pulso, pasos, pisos) al registro (`salud`). El workflow publica además **CicloLima-salud.ipa**, firmada ad hoc con `native/salud.entitlements` para que Sideloadly pida HealthKit; sin probar si el Apple ID gratis lo acepta.
- Registro del 22-dic (2 viajes grabados, a casa y al trabajo): el comentario de la IA se contradecía («más rápido… por la ausencia de tiempo detenido» y «más lento porque no hubo tiempo detenido»). Ahora `tripVerdict` calcula resultado y causa con números; la IA solo lo redacta, y si contradice se usa el texto fijo (también sin Apple Intelligence).
- Al llegar al trabajo el GPS se reinició 10 veces seguidas cada ~20 s (dentro del edificio cada reinicio daba una sola posición y reiniciaba la espera). La espera ahora solo vuelve a 15 s si llegan 2 o más posiciones.

## w) Preguntas por voz para aprender + registro del 23-dic (23-dic-2026)
- Pedido: en modo desarrollador, que al viajar la app pregunte si hay ciclovía o semáforo y contestar «sí / no» con los AirPods sin tocar nada.
- `pregTick` (en cada posición, navegando o grabando, solo con `devMode`): ciclovía al empezar (tras 150 m), donde el mapa cambia de ciclovía a pista o al revés, en «posibles ciclovías» y cada ~700 m; semáforo si estás detenido ≥10 s donde no se conoce ninguno (lejos de la salida y de la llegada); gradas con scooter a paso de caminar ~30 s. Máximo 1 cada 60 s y 12 por viaje; nunca a <200 m de un giro ni encima de otra frase. `preguntar` habla, abre `Voz.listen` 5 s, reintenta una vez; `siNo` entiende sí/no/no sé; otra frase se atiende como comando. Respuestas → `mapa` / `semMio` / `gradasMio`; `preguntas` evita repetir en la misma celda 90 días.
- Si el micrófono falla (pantalla bloqueada), la pregunta va como notificación con «Sí» / «No» (categoría `sino` en `Reloj.swift`, también en el reloj). «No preguntes más» (`nopreg`) las apaga en ese viaje. Pruebas: `pruebas/preguntas.js`.
- Registro del 23-dic: Salud confirmó «Missing com.apple.developer.healthkit entitlement» → con Apple ID gratis no hay Salud (ahora queda escrito en Ajustes y el interruptor se ve apagado). El usuario aún tenía la versión anterior (GPS reiniciándose al llegar, ya corregido en v).


## x) Contestar moviendo la cabeza con los AirPods + registro del 24-dic (24-dic-2026)
- Registro del 24-dic (2 viajes, casa ↔ trabajo): las 24 preguntas fallaron con «No se pudo usar el micrófono»: con la pantalla bloqueada iOS no deja **empezar** a grabar. Todo se contestó en la notificación (10 respuestas), que llega lenta al reloj y obliga a parar. El GPS ya no se reinicia en bucle (1 solo reinicio al abrir).
- Pedido: contestar como las llamadas en iOS 18 con los AirPods Pro 3, asintiendo o negando con la cabeza.
- **`Cabeza.swift`** (`Voz.cabeza({secs})`, `cabezaParar`, `cabezaEstado`): `CMHeadphoneMotionManager`. Separa el giro alrededor de la gravedad (negar) del giro alrededor de un eje horizontal (asentir), sin depender de cómo vengan los ejes del audífono. Pide ≥3 golpes alternados de >1,1 rad/s en 1,6 s, con un eje que domine 1,5 veces al otro (un vistazo a los lados son solo 2). Contesta `{gesto, muestras, max, motivo|err}`; sin datos a los 3 s → `err`. Permiso `NSMotionUsageDescription`; se pide con la app a la vista al empezar el viaje o al abrirla (`cabezaPermiso`).
- `preguntar`: el gesto escucha 12 s a la vez que el micrófono, y gana el primero. Si el micrófono falla, sale la notificación y se sigue esperando el gesto; si llega, se quita la pendiente. Tras 2 fallas del micrófono con la app oculta, ya no lo intenta en pantalla bloqueada (va directo al gesto). Registro: `pregunta-cabeza` (muestras, velocidad máxima por eje, si la app estaba oculta) y `cabeza:true` en `pregunta-respuesta`.
- **Sin probar en el iPhone**: si iOS entrega el movimiento de los AirPods con la pantalla bloqueada (la app sigue despierta por la ubicación), y los umbrales del gesto. El registro `pregunta-cabeza` lo dirá: `muestras` 0 = iOS no lo entrega.

## y) Sin CicloLima-salud.ipa (24-dic-2026)
- Con Apple ID gratis Salud no da permiso (confirmado en x/w), así que el workflow ya no publica CicloLima-salud.ipa y Ajustes → Apple Watch oculta la sección Salud (`#saludBox hidden`). El código (`Salud.swift`, `saludRevisar`) y `native/salud.entitlements` quedan para una cuenta pagada.

## z) Que las preguntas enseñen más + registro del 28-dic (28-dic-2026)
- Registro (24-dic tarde y 28-dic, casa ↔ trabajo): el gesto de cabeza funcionó en **24 de 24** preguntas con la pantalla bloqueada (18–114 muestras, «sí» 21, «no» 3); el micrófono sigue fallando bloqueado, pero ya no importa.
- Por qué «pregunta lo mismo»: (1) cada respuesta anotaba solo ~20 m (de donde preguntó a donde contestaste, 2 s después), y cada 700 m caía en un lugar nuevo; (2) 70 % eran «tramo» donde el mapa ya decía ciclovía y siempre contestaste «sí» (10 de 10); (3) se evitaba repetir solo en la misma celda, y con 30–120 m de diferencia volvía a preguntar.
- Ahora: cada respuesta anota también ~80 m hacia atrás (`Q.trail`; no en «cambio») y ~150 m hacia adelante mientras OSM no cambie (`Q.fill`). `pregHecha` mira un radio de 60 m. `pregConf` guarda si el mapa acertó (últimas 10 por tipo, «cy» / «st»; la primera vez se arma con el registro): con ≥6 y a lo más 1 error ya no pregunta «inicio» ni «tramo» en ese tipo, solo en cambios y posibles ciclovías. Con tus datos: en ciclovías ya confía; en calles sin ciclovía sigue preguntando (1 de 2 errores). `preguntas` y `pregConf` van en el respaldo.
- Otros del registro: al terminar, el consejo de rutas pidió BRouter con el iPhone bloqueado y se cortó a los 9 s (3 veces); salió igual con OSRM. GPS sin bucles.
- **Batería por trayecto** (pedido del 28-dic). Revisión: 5 viajes medidos (51 km), 2,5–2,7 %/km (~37–40 km con 100 %, 0,76 del fabricante). Casa → Trabajo acierta con 1–3 puntos (siempre un poco por debajo); la tarde del 24-dic (7,9 km, otro trayecto, probablemente de bajada) gastó 11 % y calculó 78 % en vez de 89 %. El promedio general ya descartaba ese viaje (filtro de mediana ±40 %). Las vueltas a casa de noche casi nunca tienen batería anotada.
- Ahora: `tkOf` (casa / trabajo a <300 m o un cuadro de ~550 m) → `battLog[].tk`; `battLearnTk` guarda en `batt[sco].tr[tk]` los últimos 6 viajes con salida y llegada (una vez por viaje, 0,5–12 %/km). `tkRate`: con ≥2, la mediana; con 1, mitad y mitad con el general. `energy()` usa el del trayecto si la ruta va de una zona conocida a otra (ya trae subidas, bajadas y sentido); el «calculé» del resumen también. La primera vez `battTkSeed` ubica los viajes viejos por fecha. Si el trayecto tiene <3 viajes, al terminar dice «anota con cuánta batería llegaste…». Ajustes → batería muestra el %/km por trayecto.

## aa) Ruta habitual al salir, «Recentrar» y modo libre + registro del 29-dic (29-dic-2026)
- Registro del 28-dic (salida del trabajo): la app proponía «Más directa»; saliste por tu camino de siempre, recalculó 3 veces en 3 min y entró en **modo libre** («ya no te doy los giros»). Para volver a dar giros pedía seguir 400 m la ruta nueva y siempre te salías antes → nunca volvió; terminaste el viaje y empezaste otro.
- Por qué no usaba tu ruta habitual: `habitFor` / `trackFrom` solo sirven si el **destino** es el de un camino grabado. Además `segDist` estaba definida dos veces y la segunda (que devuelve `[d,t]`) pisaba a la primera: `trackFrom` a mitad de camino y `voteFrom` (aprender qué opción eliges al recalcular) nunca encontraban nada. Ahora la segunda se llama `segDistT`.
- **`salidaFor(a,b)`**: de tus caminos que empiezan a <300 m (o pasan a <100 m) de donde estás, toma el primer ~1,1 km. Si va hacia el destino (≤25 % de desvío) y lo hiciste ≥2 veces (al revés cuenta 0,7), agrega la ruta «Tu salida de siempre» al planear y «Por donde sueles ir» al recalcular (`habit:true`, +0,25 de puntaje).
- Modo libre: vuelve a dar giros apenas sigues la ruta 150 m.
- **«Recentrar» se volvía loco** (video del 29-dic): BRouter tardó 9 s, empezaste a navegar antes y, al llegar las rutas tarde, `plan()` las dibujaba y encuadraba todo Lima en plena navegación. Ahora `update` / `kick` no hacen nada con `navOn`. Además «Recentrar» hacía `setZoom` y `followCam` animados a la vez; ahora `map.stop()` y un solo `followCam(…,17.5)`, que salta sin animar si el movimiento es largo.
- BRouter 400 (2–3 por plan): el perfil «Máxima ciclovía» subido al servidor se borra con el tiempo y la app guardaba su id para siempre. Con 400 se vuelve a subir y se reintenta (`perfil-renovado`); los 400 quedan en el registro con el mensaje (`brouter-error`).
