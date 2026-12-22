# Instalar CicloLima en el iPhone (gratis, desde Windows)

La app se compila sola en GitHub cada vez que se actualiza. Tú solo la descargas y la pasas al iPhone con **Sideloadly**.

## Una sola vez: preparar la PC

1. Instala **iTunes** desde la web de Apple: https://www.apple.com/itunes/download/win64 (la versión de la web, **no** la de Microsoft Store).
2. Instala **Sideloadly**: https://sideloadly.io (botón *Download for Windows*).
3. Conecta el iPhone por cable, desbloquéalo y toca **Confiar** en "¿Confiar en esta computadora?".

## Instalar (o reinstalar cada 7 días)

1. Descarga **CicloLima.ipa** de: https://github.com/JLFT2735/ciclolima/releases/tag/app
2. Abre Sideloadly. Arrastra `CicloLima.ipa` a la ventana.
3. En *Apple ID* escribe tu correo de Apple y toca **Start**. Escribe tu contraseña de Apple cuando la pida (Sideloadly la envía solo a Apple). Si tienes verificación en dos pasos, escribe el código que llega al iPhone.
4. Espera a que diga **Done**.

### Solo la primera vez, en el iPhone

1. **Ajustes → General → VPN y gestión de dispositivos →** tu Apple ID **→ Confiar**.
2. **Ajustes → Privacidad y seguridad → Modo de desarrollador →** activar. El iPhone se reinicia; al prender, toca **Activar**.
3. Abre CicloLima. Cuando pida la ubicación, elige **Permitir mientras se usa la app**. Al empezar tu primera navegación te preguntará si quieres cambiar a **Permitir siempre**: acepta, así te sigue guiando con la pantalla bloqueada.
4. Revisa **Ajustes → CicloLima → Ubicación**: que diga **Siempre** y que **Ubicación exacta** esté activada.

## Cada 7 días (lo más rápido)

Con el Apple ID gratis, Apple hace que la app deje de abrir a los 7 días. Para reinstalarla:

1. Conecta el iPhone con el cable y desbloquéalo.
2. Doble clic en **"Reinstalar CicloLima"** en el escritorio. Baja la última versión, revisa que la PC vea el iPhone y abre Sideloadly con el archivo listo.
3. En Sideloadly: arrastra **CicloLima.ipa** y presiona **Start**. Tu Apple ID ya queda guardado.

También puedes pedírselo a Claude: "reinstala CicloLima".

- **No borres la app antes de reinstalar.** Instálala encima: así **se conserva todo lo que aprendió** (velocidades, semáforos, viajes, favoritos).
- Sideloadly también puede renovarla solo: en Sideloadly, menú del iPhone → activa *Auto refresh*. La PC tiene que estar prendida, con Sideloadly abierto y en la misma red WiFi que el iPhone.

## Copia de seguridad (por si acaso)

- La app guarda sola una copia después de cada viaje en **Archivos → En mi iPhone → CicloLima**.
- Para guardarla fuera del iPhone: en la app, **Copia de seguridad → Guardar copia** y elige **Guardar en Archivos → iCloud Drive**.
- **Para pasar lo que ya aprendió la versión web:** abre la web (https://jlft2735.github.io/ciclolima/) en Safari → **Guardar copia** → guárdala en Archivos. Luego en la app: **Restaurar desde una copia** y elige ese archivo.

## Mejor voz (gratis)

Apple no deja usar la voz de Siri en otras apps, pero tiene voces de mejor calidad para descargar:

**Ajustes → Accesibilidad → Contenido leído → Voces → Español (México)** → toca **Paulina** → descarga la versión **Mejorada** o **Premium**.

Después, en CicloLima → **Voz → Locutor**, elige esa voz y toca **Probar voz**.

## Cómo se usa en la calle

1. Elige el destino y toca **Ir**.
2. Ya puedes **bloquear la pantalla** y guardar el iPhone. Arriba verás una barra o píldora azul: significa que la app sigue usando el GPS.
3. Con audífonos y Apple Music sonando, la música **baja de volumen** cuando la app habla y luego vuelve a la normalidad.
4. Al llegar, la app guarda el viaje y aprende de él.

## Grabar un viaje sin navegar

Para rutas que ya conoces: toca **● Grabar viaje sin navegar**, bloquea la pantalla y pedalea. Al terminar, toca **Finalizar**. La app no te da indicaciones, pero aprende igual: tu velocidad en ciclovía y en pista, cuánto esperas en cada semáforo y cuánto tardas según la hora. Además guarda tu camino: la próxima vez que planees ese trayecto, te aparece como **"Tu ruta habitual"**, con indicaciones de giro.

## Apple Watch (gratis, sin instalar nada en el reloj)
Con Apple ID gratis Sideloadly **quita la app del reloj** («Watch apps are currently supported for paid developer accounts only»). Por eso el reloj se usa de 3 formas que no necesitan instalar nada en él. Todo se configura en CicloLima → **Ajustes → Apple Watch**.

**1. Avisos en el reloj.** Con el **iPhone bloqueado**, los giros y las gradas llegan al reloj como notificación: vibra («⬅️ Pronto a la izquierda») y trae los botones **Aquí SÍ hay ciclovía**, **Aquí NO hay ciclovía** y **Hay gradas**. La primera vez toca **Permitir** notificaciones. (Con la pantalla del iPhone prendida, iOS no las pasa al reloj.)

**2. Botones en la esfera (app Atajos).** Un toque y se anota donde estás, aunque el iPhone esté desbloqueado:
1. En Ajustes → Apple Watch toca **Copiar enlace** de un botón (por ejemplo «Aquí NO hay ciclovía»).
2. App **Atajos** → **+** → busca **Obtener contenido de URL** → pega el enlace.
3. Arriba ponle el nombre («No hay ciclovía») → en **ⓘ** activa **Mostrar en Apple Watch**.
4. Repite con «Aquí SÍ hay ciclovía» y «Hay gradas».
5. En el reloj: mantén presionada la esfera → **Editar** → **Complicaciones** → **Atajos** → elige el atajo.

Durante el viaje la app lo recibe en unos segundos, lo anota y te lo confirma (voz y notificación). El aviso pasa por ntfy.sh y solo lleva «cy», «st» o «gradas»: ni tu ubicación ni tu nombre.

**3. Sensores del reloj (app Salud).** Instala **CicloLima-salud.ipa** en vez de CicloLima.ipa (trae el permiso de Salud) y en Ajustes → Apple Watch activa **Aprender de mi Apple Watch**. Después de cada viaje la app lee los pisos, pasos y pulso que midió el reloj: si subiste pisos a pie a mitad del camino, anota gradas ahí. Para más detalle, inicia en el reloj el entrenamiento **Ciclismo exterior**. Si Sideloadly da error con CicloLima-salud.ipa (el Apple ID gratis podría no permitir Salud), instala CicloLima.ipa: lo demás funciona igual.

**4. El viaje en la Pila inteligente.** Gira la corona hacia arriba: el viaje aparece como Actividad en vivo. Si no, en el iPhone: app Watch → **Pila inteligente** → **Actividades en vivo**.

## Si algo falla

| Problema | Qué hacer |
|---|---|
| "No se puede verificar la app" | Ajustes → General → VPN y gestión de dispositivos → Confiar. |
| La app no abre después de unos días | Pasaron los 7 días: reinstala con Sideloadly (sin borrarla). |
| No habla con la pantalla bloqueada | Ajustes → CicloLima → Ubicación → **Siempre**. Revisa que el volumen no esté en cero. |
| Sideloadly no ve el iPhone ("no device detected") | Desbloquea el iPhone y toca Confiar. Si sigue igual, falta **Apple Mobile Device Support**: `winget install Apple.AppleMobileDeviceSupport` y vuelve a abrir Sideloadly. |
| Sideloadly dice "maximum apps" | Con el Apple ID gratis solo puedes tener 3 apps instaladas así. Borra otra app instalada con Sideloadly. |
