// Preguntas para aprender (23-dic): en modo desarrollador la app pregunta en voz alta («¿Aquí hay ciclovía?»,
// «¿Estás esperando en un semáforo?») y abre el micrófono sola; contestas «sí» o «no» con los AirPods.
// Las llama test.js (todas, o solo estas: node pruebas/test.js preguntasT)
module.exports = ({ mockNet, ok, HOME, PTS, REPO }) => async browser => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.route(/capacitor\.js$/, r => r.fulfill({ contentType: 'application/javascript', body: '' }));
  await mockNet(page);
  await page.clock.install({ time: new Date('2026-12-23T08:30:00-05:00') });
  await page.addInitScript(() => {
    const log = window.__log = { spoken: [], watch: [], listens: 0 }; window.__ls = {}; window.__heard = []; window.__micErr = false; window.__gesto = null; log.cabeza = 0;
    const prefs = { vehicle: '"bike"', devMode: 'true', voiceCfg: '{"id":"x","rate":1,"progress":true}' };
    const px = o => new Proxy(o, { get: (t, k) => k in t ? t[k] : k === 'then' ? undefined : async () => ({ files: [], keys: [], voices: [], remove() {} }) });
    const plugins = { Preferences: { keys: async () => ({ keys: Object.keys(prefs) }), get: async ({ key }) => ({ value: prefs[key] ?? null }), set: async ({ key, value }) => { prefs[key] = value; } },
      Share: px({}), Filesystem: px({}),
      Voz: px({ voices: async () => ({ voices: [{ id: 'x', name: 'Paulina', lang: 'es-MX', q: 'enhanced' }] }), speak: async o => { log.spoken.push(o.text); }, aiStatus: async () => ({ ok: false, why: '' }),
        addListener: async (n, cb) => { window.__ls[n] = cb; return { remove: async () => {} }; }, watchSend: async d => { log.watch.push(d); },
        cabeza: ({ secs }) => { log.cabeza++; const g = window.__gesto; window.__gesto = null; return new Promise(r => { const fin = x => { window.__cabFin = null; r(x); }; window.__cabFin = () => fin({ gesto: null, muestras: 50, motivo: 'cancelada' }); setTimeout(() => fin({ gesto: g, muestras: 50, motivo: g ? 'gesto' : 'tiempo' }), g ? 400 : secs * 1000); }); },
        cabezaParar: async () => { if (window.__cabFin) window.__cabFin(); }, cabezaEstado: async () => ({ disponible: true, permiso: 'ok' }), stopListen: async () => {},
        listen: async () => { log.listens++; if (window.__micErr) { window.__micErr = false; throw new Error('No se pudo usar el micrófono'); } return { text: window.__heard.shift() || '' }; } }),
      BackgroundGeolocation: { addWatcher: async (opt, cb) => { window.__geoCb = cb; return 'w1'; }, removeWatcher: async () => {} } };
    window.Capacitor = { isNativePlatform: () => true, registerPlugin: n => plugins[n] };
  });
  const send = (p, spd = 5) => page.evaluate(([la, lo, s]) => window.__geoCb({ latitude: la, longitude: lo, accuracy: 6, speed: s, bearing: 90, time: Date.now() }), [p[0], p[1], spd]);
  const spoken = () => page.evaluate(() => window.__log.spoken.join(' | '));
  const wait = async (n = 6) => { for (let i = 0; i < n; i++) { await page.clock.runFor(250); await page.waitForTimeout(40); } };
  const ls = k => page.evaluate(k => JSON.parse(localStorage.getItem(k)), k);
  const ev = () => page.evaluate(() => JSON.parse(localStorage.getItem('alog') || '[]'));
  const nPreg = async () => (await page.evaluate(() => window.__log.spoken.filter(t => /\?/.test(t) && /ciclovía|semáforo|gradas/.test(t)).length));
  await page.goto('file:///' + REPO + '/www/index.html'); await page.clock.runFor(1500);
  await send(HOME, 0); await page.clock.runFor(500);

  ok('preguntas: entiende sí / no / no sé, y «no preguntes más» no es un «no»', await page.evaluate(() => [siNo('Sí'), siNo('sí hay'), siNo('No'), siNo('no hay'), siNo('No sé'), siNo('claro'), siNo('no preguntes más'), siNo('cuánto me falta')].join(',')) === 'si,si,no,no,nose,si,,');

  // 1) grabando: al empezar a rodar pregunta por la ciclovía; «sí» → Mi mapa
  await page.click('#bRec'); await wait(4);
  await page.evaluate(() => window.__heard.push('Sí'));
  for (let i = 1; i <= 6; i++) { await page.clock.runFor(8000); await send(PTS[i]); await wait(2); }
  await wait(8);
  const sp1 = await spoken();
  ok('preguntas: al empezar pregunta «¿Aquí hay ciclovía? Di sí o no» y abre el micrófono solo', /Pregunta para aprender: ¿Aquí hay ciclovía\? Di sí o no, o mueve la cabeza\./.test(sp1) && (await page.evaluate(() => window.__log.listens)) >= 1, sp1.slice(-200));
  const mp = await ls('mapa');
  ok('preguntas: «sí» anota ciclovía en Mi mapa y lo agradece', mp && Object.values(mp).some(v => v[0] === 'cy') && /Gracias\. Anotado: aquí hay ciclovía/.test(sp1), JSON.stringify(mp));
  ok('preguntas: no repite enseguida', (await nPreg()) === 1, String(await nPreg()));

  // 2) detenido >10 s donde no conoce semáforo → pregunta; «no» → tus semáforos (no hay)
  for (let i = 7; i <= 12; i++) { await page.clock.runFor(8000); await send(PTS[i]); await wait(1); }
  await page.evaluate(() => { window.__Q.last = 0; window.__Q.since = 0; window.__heard.push('No'); });
  for (let k = 0; k < 6; k++) { await page.clock.runFor(3000); await send(PTS[12], 0); await wait(1); }
  await wait(8);
  const sp2 = await spoken(), sm = await ls('semMio');
  ok('preguntas: detenido donde no conoce semáforo → «¿Estás esperando en un semáforo?»', /¿Estás esperando en un semáforo\?/.test(sp2), sp2.slice(-200));
  ok('preguntas: «no» se guarda como «aquí no hay semáforo»', sm && Object.values(sm).length === 1 && Object.values(sm)[0][0] === 0, JSON.stringify(sm));

  // 3) sin micrófono (pantalla bloqueada): la pregunta va como notificación con Sí / No (también al reloj)
  await page.evaluate(() => { window.__Q.last = 0; window.__Q.since = 800; window.__micErr = true; });
  for (let i = 13; i <= 15; i++) { await page.clock.runFor(8000); await send(PTS[i]); await wait(2); }
  await wait(8);
  const q = (await page.evaluate(() => window.__log.watch)).filter(d => d.t === 'pregunta' && d.sino).slice(-1)[0];
  ok('preguntas: sin micrófono → notificación con Sí / No', q && /ciclovía/.test(q.q) && q.id, JSON.stringify(q));
  await page.evaluate(id => window.__ls.reloj({ t: 'respuesta', id, si: false }), q && q.id); await wait(3);
  const mp2 = await ls('mapa');
  ok('preguntas: el «No» de la notificación también se anota', Object.values(mp2).some(v => v[0] === 'st') && /Anotado: aquí no hay ciclovía/.test(await spoken()), JSON.stringify(mp2));

  // 3b) asentir con la cabeza (AirPods) contesta «sí» aunque no haya micrófono
  await page.evaluate(() => { window.__Q.last = 0; window.__Q.since = 800; window.__micErr = true; window.__gesto = 'si'; });
  const nr = (await ev()).filter(e => e[1] === 'pregunta-respuesta').length;
  for (let i = 16; i <= 18; i++) { await page.clock.runFor(8000); await send(PTS[i]); await wait(2); }
  await wait(8);
  const rs = (await ev()).filter(e => e[1] === 'pregunta-respuesta'), ult = rs[rs.length - 1];
  ok('preguntas: asentir con los AirPods contesta «sí» sin tocar nada', rs.length > nr && ult[2].resp === 'si' && ult[2].cabeza === true && !ult[2].notif, nr + ' ' + rs.length + ' ' + JSON.stringify(ult));
  ok('preguntas: el gesto quita la pregunta pendiente de la notificación', (await page.evaluate(() => Object.keys(window.__Q.pend).length)) === 0);
  // 3c) con micrófono: negar con la cabeza mientras escucha → «no»
  await page.evaluate(() => { window.__Q.last = 0; window.__Q.since = 800; window.__Q.fill = null; window.__gesto = 'no'; });
  for (let i = 24; i <= 26; i++) { await page.clock.runFor(8000); await send(PTS[i]); await wait(2); }
  await wait(8);
  const rs2 = (await ev()).filter(e => e[1] === 'pregunta-respuesta'), u2 = rs2[rs2.length - 1];
  ok('preguntas: negar con la cabeza contesta «no»', rs2.length > rs.length && u2[2].resp === 'no' && u2[2].cabeza === true, JSON.stringify(u2));
  ok('preguntas: se registra lo que midieron los AirPods', (await ev()).some(e => e[1] === 'pregunta-cabeza' && e[2].muestras === 50));

  // 3d) aprende más que el punto: lo de atrás y ~150 m hacia adelante quedan en Mi mapa (ya no pregunta ahí)
  const cel = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('mapa') || '{}')).length);
  ok('preguntas: cada respuesta anota también lo de atrás y lo de adelante (≥5 celdas)', cel >= 5, String(cel));
  // 3e) si el mapa acierta siempre, deja de preguntar por tramos (solo en cambios y posibles ciclovías)
  const conf = await page.evaluate(() => { const pc = JSON.parse(localStorage.getItem('pregConf') || '{}'); return pc; });
  ok('preguntas: guarda cuánto acierta el mapa', conf && Array.isArray(conf.cy) && Array.isArray(conf.st) && conf.cy.length + conf.st.length >= 2, JSON.stringify(conf));

  ok('preguntas: tras 6 aciertos del mapa deja de preguntar por tramos; un 2.º error lo vuelve a activar', await page.evaluate(() => { const r = []; r.push(pregConfia('cy')); for (let i = 0; i < 6; i++) pregConfAdd('cy', true); r.push(pregConfia('cy')); pregConfAdd('cy', false); r.push(pregConfia('cy')); pregConfAdd('cy', false); r.push(pregConfia('cy')); return r.join(','); }) === 'false,true,true,false');
  // 4) «no preguntes más» la apaga en este viaje
  await page.evaluate(() => { window.__Q.last = 0; window.__Q.since = 800; window.__Q.fill = null; window.__heard.push('no preguntes más'); });
  for (let i = 30; i <= 32; i++) { await page.clock.runFor(8000); await send(PTS[i]); await wait(2); }
  await wait(8);
  const n4 = await nPreg();
  await page.evaluate(() => { window.__Q.last = 0; window.__Q.since = 800; });
  for (let i = 36; i <= 39; i++) { await page.clock.runFor(8000); await send(PTS[i]); await wait(2); }
  await wait(6);
  ok('preguntas: «no preguntes más» las apaga hasta el próximo viaje', /no te pregunto más en este viaje/.test(await spoken()) && (await nPreg()) === n4, n4 + ' ' + (await nPreg()));

  await page.click('#bEnd').catch(() => {}); await wait(4);
  // salida de siempre: de casa sales por las mismas calles aunque vayas a un lugar nuevo
  const sal = await page.evaluate(() => {
    const W = [-12.0900, -77.0860], via = [[-12.0900, -77.0835], [-12.0900, -77.0810], [-12.0900, -77.0785], [-12.0900, -77.0760], [-12.0900, -77.0735]];
    window.__setTracks([{ f: W, t: [-12.0900, -77.0600], via, n: 4, last: 1 }]);
    const r1 = salidaFor({ lat: W[0], lon: W[1] }, { lat: -12.0950, lon: -77.0550 });   // destino nuevo, hacia el mismo lado
    const r2 = salidaFor({ lat: W[0], lon: W[1] }, { lat: -12.0900, lon: -77.1100 });   // destino al otro lado
    window.__setTracks([{ f: W, t: [-12.0900, -77.0600], via, n: 1, last: 1 }]);
    const r3 = salidaFor({ lat: W[0], lon: W[1] }, { lat: -12.0950, lon: -77.0550 });   // una sola vez: aún no es costumbre
    const r4 = (window.__setTracks([{ f: W, t: [-12.0900, -77.0600], via, n: 4, last: 1 }]), salidaFor({ lat: -12.0900, lon: -77.0811 }, { lat: -12.0950, lon: -77.0550 }));   // ya en camino
    window.__setTracks([]);
    return { r1: r1 && r1.via.length, km1: r1 && +(Math.abs(r1.via[r1.via.length - 1].lon + 77.0860) * 108.8).toFixed(1), r2, r3, r4: r4 && r4.via.length };
  });
  ok('salida de siempre: la usa para un destino nuevo hacia el mismo lado (primer ~1 km)', sal.r1 >= 3 && sal.km1 <= 1.4, JSON.stringify(sal));
  ok('salida de siempre: no si el destino queda al otro lado, ni si solo saliste así una vez', !sal.r2 && !sal.r3, JSON.stringify(sal));
  ok('salida de siempre: también al recalcular a mitad de esa salida', sal.r4 >= 1, JSON.stringify(sal));
  ok('preguntas: sin errores de JavaScript', errors.length === 0, errors.join(' | '));
  await ctx.close();
};
