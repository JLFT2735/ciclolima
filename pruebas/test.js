// Prueba de CicloLima: viaje simulado en modo app nativa (plugins falsos) y modo web.
const { chromium } = require('playwright');
const path = require('path');
const setPg = async (page, pg) => { await page.evaluate(p => { window.openSettings(); if (p) window.settingsGo(p); }, pg); await page.waitForTimeout(450); };
const closeSet = async page => { await page.evaluate(() => window.closeSettings()); await page.waitForTimeout(450); };
const REPO = path.resolve(__dirname, '..').split(path.sep).join('/');
require('fs').mkdirSync(path.join(__dirname, 'capturas'), { recursive: true });

// Ruta falsa: casa → 1,7 km al este (ciclovía, semáforo a mitad) → giro a la izquierda → 550 m al norte (pista)
const HOME = [-12.0900, -77.0860], TURN = [-12.0900, -77.0700], END = [-12.0850, -77.0700], SIG = [-12.0900, -77.0780];
function line(a, b, step) { const n = Math.ceil(Math.hypot((b[0]-a[0])*110540, (b[1]-a[1])*108800) / step); const out = []; for (let i = 0; i <= n; i++) out.push([a[0]+(b[0]-a[0])*i/n, a[1]+(b[1]-a[1])*i/n]); return out; }
const leg1 = line(HOME, TURN, 40), leg2 = line(TURN, END, 40).slice(1);
const PTS = leg1.concat(leg2);
function d(a, b) { const R = 6371000, r = x => x*Math.PI/180; const h = Math.sin(r(b[0]-a[0])/2)**2 + Math.cos(r(a[0]))*Math.cos(r(b[0]))*Math.sin(r(b[1]-a[1])/2)**2; return 2*R*Math.asin(Math.sqrt(h)); }
const sigIdx = PTS.findIndex(p => Math.abs(p[1]-SIG[1]) < 0.0002 && p[0] === HOME[0]);
const SIGP = PTS[sigIdx];
const row = (p, dist, way, node) => [String(Math.round(p[1]*1e6)), String(Math.round(p[0]*1e6)), '0', String(Math.round(dist)), '1000', '0', '0', '0', '0', way, node, '0', '0'];
const turnIdx = leg1.length - 1;
const brouterJson = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { 'filtered ascend': '3', messages: [
  ['Longitude','Latitude','Elevation','Distance','CostPerKm','ElevCost','TurnCost','NodeCost','InitialCost','WayTags','NodeTags','Time','Energy'],
  row(SIGP, d(HOME, SIGP), 'highway=cycleway', 'highway=traffic_signals'),
  row(TURN, d(SIGP, TURN), 'highway=cycleway', ''),
  row(END, d(TURN, END), 'highway=residential', ''),
] }, geometry: { type: 'LineString', coordinates: PTS.map(p => [p[1], p[0], 100]) } }] };

// OpenStreetMap en vivo (Overpass): vacío salvo en la prueba de "ciclovía nueva"
const OVP = { elements: [], calls: 0 };
// ciclovías vistas en fotos: en las pruebas, todo confirmado salvo que se diga otra cosa (FOT.json)
const FOT = { json: null };
// escaleras de OSM (gradas.json): ninguna salvo en la prueba de gradas (GRA.json)
const GRA = { json: null };
const celdas = pts => { const o = new Set(); for (let i = 1; i < pts.length; i++) for (let k = 0; k <= 40; k++) { const f = k / 40; o.add(Math.round((pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f) * 2500) + ',' + Math.round((pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f) * 2500)); } return [...o].flatMap(c => c.split(',').map(Number)); };
async function mockNet(page) {
  await page.route(/gradas\.json/, r => r.fulfill({ json: GRA.json || { base: '2026-12-21', w: [] } }));
  await page.route(/ciclovias-fotos.json/, r => r.fulfill({ json: FOT.json || { meses: { '2025-07': celdas(PTS) }, extra: [], area: [-12.3, -77.2, -11.8, -76.8], revisado: '2026-12-06' } }));
  await page.route(/overpass-api\.de|maps\.mail\.ru|overpass\.kumi/, r => { OVP.calls++; r.fulfill({ json: { osm3s: { timestamp_osm_base: '2026-12-04T23:00:00Z' }, elements: OVP.elements }, headers: { 'access-control-allow-origin': '*' } }); });
  await page.route(/open-meteo/, r => r.fulfill({ json: { current: { temperature_2m: 20, precipitation: 0, wind_speed_10m: 10, wind_direction_10m: 200 } } }));
  await page.route(/brouter\.de\/brouter\/profile/, r => r.fulfill({ json: { profileid: 'custom_test' } }));
  await page.route(/brouter\.de\/brouter\?/, r => r.fulfill({ json: brouterJson, headers: { 'access-control-allow-origin': '*' } }));
  await page.route(/routing\.openstreetmap\.de/, r => r.fulfill({ status: 500, body: 'x' }));
  await page.route(/nominatim|photon|arcgis\.com\/arcgis\/rest\/services\/World\/Geocode/, r => r.fulfill({ json: { address: { road: 'Av. Prueba' }, features: [], candidates: [] } }));
  await page.route(/photon\.komoot\.io\/api\/\?q=fin/, r => r.fulfill({ json: { features: [{ geometry: { coordinates: [END[1], END[0]] }, properties: { name: 'Fin de prueba', osm_key: 'place' } }] } }));
  await page.route(/server\.arcgisonline\.com|tile-cyclosm|google\.com/, r => r.fulfill({ status: 204, body: '' }));
}

const results = []; const ok = (name, cond, extra = '') => { results.push([cond ? 'OK ' : 'FALLA', name, extra]); };

async function native(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.route(/capacitor\.js$/, r => r.fulfill({ contentType: 'application/javascript', body: '' }));
  await mockNet(page);
  await page.clock.install({ time: new Date('2026-12-03T07:30:00-05:00') });
  await page.addInitScript(() => {
    const log = window.__log = { spoken: [], watchers: [], removed: [], prefsSet: [], files: [], shares: [] };
    const prefs = window.__prefs = { speedSel: '"18"' };
    let wid = 0;
    const plugins = {
      Preferences: { keys: async () => ({ keys: Object.keys(prefs) }), get: async ({ key }) => ({ value: prefs[key] ?? null }), set: async ({ key, value }) => { prefs[key] = value; log.prefsSet.push(key); } },
      BackgroundGeolocation: { addWatcher: async (opt, cb) => { const id = 'w' + (++wid); log.watchers.push({ id, opt }); window.__geoCb = cb; return id; }, removeWatcher: async ({ id }) => { log.removed.push(id); }, openSettings: async () => {} },
      Voz: { voices: async () => ({ voices: [
        { id: 'com.apple.eloquence.es-MX.Eddy', name: 'Eddy (español (México))', lang: 'es-MX', q: 'default' },
        { id: 'com.apple.voice.compact.es-ES.Monica', name: 'Mónica', lang: 'es-ES', q: 'default' },
        { id: 'com.apple.voice.enhanced.es-MX.Paulina', name: 'Paulina (mejorada)', lang: 'es-MX', q: 'enhanced' },
      ] }), speak: async o => { log.spoken.push(o); }, stop: async () => {},
        startHeading: async () => { log.heading = 'on'; }, stopHeading: async () => { log.heading = 'off'; },
        addListener: async (ev, cb) => { window.__headingCb = cb; return { remove: async () => {} }; },
        liveStart: async o => { (log.live = log.live || []).push(['start', o]); }, liveUpdate: async o => { (log.live = log.live || []).push(['update', o, Date.now()]); }, liveEnd: async o => { (log.live = log.live || []).push(['end', o || null]); } },
      Filesystem: { writeFile: async o => { log.files.push(o); return { uri: 'file:///tmp/' + o.path }; },
        readdir: async ({ path }) => ({ files: [...new Set(log.files.filter(f => f.path.startsWith(path + '/')).map(f => f.path.slice(path.length + 1)))].map(name => ({ name })) }),
        deleteFile: async () => {}, getUri: async ({ path }) => ({ uri: 'file:///docs/' + path }) },
      Share: { share: async o => { log.shares.push(o); } },
    };
    window.Capacitor = { isNativePlatform: () => true, registerPlugin: n => plugins[n] };
  });
  await page.goto('file:///' + REPO + '/www/index.html');
  await page.clock.runFor(1500);
  const send = async (p, spd = 5) => { await page.evaluate(([la, lo, s]) => window.__geoCb({ latitude: la, longitude: lo, accuracy: 6, speed: s, bearing: null, time: Date.now() }), [p[0], p[1], spd]); };

  ok('restaura datos guardados en Preferences (velocidad 18)', (await page.locator('#spd .chip.on').textContent()) === '18 km/h');
  let log = await page.evaluate(() => window.__log);
  ok('GPS inicial sin segundo plano', log.watchers.length === 1 && !log.watchers[0].opt.backgroundMessage);
  ok('elige la voz mejorada (Paulina) y no la Eloquence', (await page.locator('#voices .chip.on').textContent()).startsWith('Paulina'), await page.locator('#voices .chip.on').textContent());
  ok('oculta "modo música" en la app', await page.locator('#bMusicMode').isHidden());

  await send(HOME, 0);
  await page.click('[data-fav="ida"]');
  await page.waitForSelector('#bGo', { timeout: 10000 });
  ok('ruta con ciclovía y 1 semáforo', /de ciclovía · 76%/.test(await page.locator('#routes').innerText()) && await page.locator('.nd.signal').count() === 1, (await page.locator('#routes .r').first().innerText()).replace(/\s+/g, ' ').slice(0, 140));
  await page.click('#bGo');
  await page.clock.runFor(500);
  log = await page.evaluate(() => window.__log);
  const navW = log.watchers[log.watchers.length - 1];
  ok('al navegar pide GPS en segundo plano', !!navW.opt.backgroundMessage && log.removed.includes('w1'), JSON.stringify(navW.opt));
  ok('habla con la voz nativa elegida', log.spoken.length > 0 && /^Vamos/.test(log.spoken[0].text) && log.spoken[0].voice === 'com.apple.voice.enhanced.es-MX.Paulina', log.spoken[0] && log.spoken[0].text);

  ok('mapa gira durante la navegación y aparecen 🧭 y 🚩', await page.evaluate(() => document.getElementById('map').classList.contains('rot')) && await page.locator('#bRot').isVisible() && await page.locator('#bMark').isVisible());
  ok('enciende la brújula del iPhone', (await page.evaluate(() => window.__log)).heading === 'on');
  // recorrer la ruta a ~18 km/h; esperar 32 s en el semáforo (detenido: la brújula marca el rumbo)
  for (let i = 0; i < PTS.length; i++) {
    await page.clock.runFor(8000);
    await send(PTS[i]);
    if (i === 5) await page.click('#bMark');
    if (i === sigIdx) {
      for (let k = 0; k < 8; k++) { await page.clock.runFor(4000); await page.evaluate(() => window.__headingCb && window.__headingCb({ h: 130, acc: 10 })); await send(PTS[i], 0); }
      const tf = await page.evaluate(() => document.getElementById('map').style.transform), ang = +((tf.match(/rotate\((-?[\d.]+)deg/) || [])[1]);
      ok('detenido, el mapa gira con la brújula (rumbo 130°)', Math.abs(((ang + 130) % 360 + 540) % 360 - 180) <= 3, tf);
      // video del 4-dic: con la brújula temblando, la flecha "bailaba" a los lados. Ahora el mapa gira alrededor de ti: la flecha no se mueve
      const pos = [];
      for (const h of [140, 118, 152, 125, 60, 200, 133, 128, 310, 135]) {
        await page.evaluate(h => window.__headingCb({ h, acc: 10 }), h);
        await page.clock.runFor(250); await page.waitForTimeout(120);
        pos.push(await page.evaluate(() => { const r = document.querySelector('#meEl .ar').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
      }
      const spread = Math.max(...pos.map(p => Math.hypot(p[0] - pos[0][0], p[1] - pos[0][1])));
      ok('la flecha se queda quieta en pantalla mientras el mapa gira', spread < 4, spread.toFixed(1) + ' px');
      // registros 10/11-dic: detenido, la brújula salta 30–180° al mover el manubrio. El mapa no debe seguir esos saltos
      await page.clock.runFor(1500);
      const tf2 = await page.evaluate(() => document.getElementById('map').style.transform), ang2 = +((tf2.match(/rotate\((-?[\d.]+)deg/) || [])[1]);
      ok('brújula saltando detenido: el mapa se queda en su rumbo', Math.abs(((ang2 + 130) % 360 + 540) % 360 - 180) <= 6, tf2);
    }
  }
  await page.clock.runFor(4000); await send(END, 0);
  await page.clock.runFor(4000);
  log = await page.evaluate(() => window.__log);
  const texts = log.spoken.map(s => s.text);
  ok('avisa el semáforo', texts.some(t => /Semáforo adelante/.test(t)));
  ok('avisa el giro a la izquierda', texts.some(t => /izquierda/i.test(t)));
  ok('avisa fin de ciclovía', texts.some(t => /Termina la ciclovía|termina la ciclovía/.test(t)));
  ok('anuncia llegada', texts.some(t => /Has llegado/.test(t)));
  ok('vuelve a GPS sin segundo plano al terminar', !log.watchers[log.watchers.length - 1].opt.backgroundMessage);
  ok('muestra resumen', await page.locator('#sumSheet').isVisible(), await page.locator('#sumNote').innerText());
  const prefs = await page.evaluate(() => window.__prefs);
  const trips = JSON.parse(prefs.trips || '[]'), sigs = JSON.parse(prefs.sigs || '{}'), learn = JSON.parse(prefs.learn || '{}'), picks = JSON.parse(prefs.picks || '{}'), tod = JSON.parse(prefs.tod || '{}');
  ok('guarda el viaje con origen y destino', trips.length === 1 && trips[0].fLat != null && trips[0].tLat != null, JSON.stringify(trips[0]));
  const sv = Object.values(sigs)[0];
  ok('aprende la espera de ESE semáforo (~32 s)', sv && sv.n === 1 && sv.s >= 24 && sv.s <= 44, JSON.stringify(sigs));
  ok('aprende velocidad en ciclovía y pista', learn.bike && learn.bike.cy.m > 1000 && learn.bike.st.m > 200, JSON.stringify(learn.bike));
  ok('registra la ruta elegida', Object.values(picks).reduce((a, b) => a + b, 0) === 1, JSON.stringify(picks));
  ok('registra factor de hora punta mañana', tod['bike:am'] && tod['bike:am'].n === 1, JSON.stringify(tod));
  ok('copia automática en Documentos', log.files.some(f => f.directory === 'DOCUMENTS' && /respaldo/.test(f.path)));
  ok('al terminar, el mapa vuelve al norte y se apaga la brújula', !(await page.evaluate(() => document.getElementById('map').classList.contains('rot'))) && log.heading === 'off');
  const regs = log.files.filter(f => /^registros\/viaje-.*navegacion\.json$/.test(f.path));
  const reg = regs.length ? JSON.parse(regs[regs.length - 1].data) : null;
  ok('registro del viaje en Documentos/registros', !!reg && reg.fix.length > 40 && reg.rutas.length === 1 && reg.rutas[0].tramos.length >= 2, reg ? `${regs[0].path} · ${reg.fix.length} GPS · ${reg.ev.length} eventos` : '');
  ok('registro: voz, 🚩 marca, brújula y resumen', !!reg && reg.ev.some(e => e[1] === 'voz') && reg.ev.some(e => e[1] === 'marca' && e[2].tramo === 'cy') && reg.cmp.length > 0 && reg.resumen && reg.resumen.arrived === true, reg ? JSON.stringify(reg.ev.filter(e => e[1] !== 'voz').slice(0, 4)) : '');
  ok('aprende velocidad por zonas', Object.keys(JSON.parse(prefs.zones || '{}')).length >= 3, Object.keys(JSON.parse(prefs.zones || '{}')).length + ' zonas');
  ok('guarda tu camino con el tiempo medido', JSON.parse(prefs.tracks || '[]').some(t => t.secs && t.secs.bike), (prefs.tracks || '').slice(0, 160));
  await page.clock.runFor(3000);
  ok('consejo después del viaje', await page.locator('#sumTip').isVisible() && /rutas más rápidas|min menos|min más rápido/.test(await page.locator('#sumTip').innerText()), await page.locator('#sumTip').innerText().catch(() => ''));
  ok('lista de registros en Ajustes', /navegación/.test(await page.locator('#logBox').textContent()), await page.locator('#logBox').textContent());

  await page.click('#sumOk');
  // repetir el mismo trayecto: muestra tu promedio
  await page.click('[data-fav="ida"]');
  await page.waitForSelector('#bGo');
  await page.clock.runFor(500);
  ok('muestra "tu promedio en este trayecto"', /Tu promedio en este trayecto/.test(await page.locator('#routes').innerText()));
  // probar voz → abreviatura
  await setPg(page, 'voz');
  await page.click('#bTestVoice');
  log = await page.evaluate(() => window.__log);
  ok('lee "Av." como "avenida"', /avenida La Marina/.test(log.spoken[log.spoken.length - 1].text), log.spoken[log.spoken.length - 1].text);
  // exportar copia
  await closeSet(page); await setPg(page, 'copia');
  await page.click('#bExport');
  await page.clock.runFor(200);
  log = await page.evaluate(() => window.__log);
  const exp = log.files.find(f => f.directory === 'CACHE');
  ok('exporta copia y abre compartir', !!exp && log.shares.length === 1 && JSON.parse(exp.data).data.trips.length === 1);
  await closeSet(page);
  // scooter Grin Smax
  await setPg(page, 'veh'); await page.click('[data-veh="scooter"]'); await page.click('[data-sco="grin"]'); await closeSet(page);
  await page.waitForSelector('#bCmp');
  const rsub = await page.locator('#routes .r').first().innerText();
  ok('Grin: muestra batería por ruta', /% de batería/.test(rsub), rsub.replace(/\s+/g, ' ').slice(0, 160));
  await page.click('#bCmp');
  const grinRow = await page.locator('#cmpTable tr.me').innerText();
  ok('Grin en la tabla con consumo real y alquiler', /Grin Smax/.test(grinRow) && /18,4 Wh\/km/.test(grinRow) && /219,90\/mes/.test(grinRow), grinRow.replace(/\s+/g, ' '));
  await page.click('#cmpOk');
  await page.fill('#battNow', '80'); await page.locator('#battNow').dispatchEvent('change');
  const rs2 = await page.locator('#routes .r').first().innerText();
  ok('Grin: con la batería de ahora dice con cuánto llegas', /llegas con ~7\d%/.test(rs2), rs2.replace(/\s+/g, ' ').slice(0, 200));

  // recálculo: salirse de la ruta → pide varias rutas y elige una (queda en el registro)
  await send(HOME, 0); await page.clock.runFor(500);
  await page.click('#bGo'); await page.clock.runFor(200);
  ok('scooter: al tocar Ir pregunta la batería (estimada 80%)', await page.locator('#battSheet').isVisible() && /Estimada: 80%/.test(await page.locator('#bsNote').innerText()), await page.locator('#bsNote').innerText());
  await page.click('#bsSkip'); await page.clock.runFor(500);
  for (const k of [1, 2, 3, 4]) { await page.clock.runFor(3000); await send([HOME[0] + 0.0012 + k * 0.0003, HOME[1] + 0.001]); }
  await page.clock.runFor(2000);
  log = await page.evaluate(() => window.__log);
  ok('recalcula y anuncia la nueva llegada', log.spoken.some(s => /Recalculando/.test(s.text)) && log.spoken.some(s => /Nueva ruta\. Llegas a las/.test(s.text)), log.spoken.slice(-3).map(s => s.text).join(' | '));
  await page.click('#bEnd'); await page.clock.runFor(1000);
  log = await page.evaluate(() => window.__log);
  const reg2 = JSON.parse(log.files.filter(f => /^registros\//.test(f.path)).slice(-1)[0].data);
  ok('registro del recálculo con opciones', reg2.ev.some(e => e[1] === 'recalcula') && reg2.ev.some(e => e[1] === 'nueva-ruta' && e[2].opciones.length >= 1) && reg2.rutas.length === 2 && reg2.bateria && reg2.bateria.pct === 80 && log.spoken.some(s => /Batería 80 por ciento: llegas con unos 7\d/.test(s.text)), JSON.stringify(reg2.ev.find(e => e[1] === 'nueva-ruta')).slice(0, 200));
  ok('scooter: pide la batería al llegar con la de salida ya puesta', !(await page.locator('#battBox').isHidden()) || reg2.resumen.dist < 1000, String(reg2.resumen.dist));
  await page.click('#sumOk');

  // grabar un viaje sin navegar
  await setPg(page, 'veh'); await page.click('[data-veh="bike"]'); await closeSet(page);
  const brReqs = []; page.on('request', r => { if (/brouter\.de\/brouter\?/.test(r.url())) brReqs.push(r.url()); });
  const before = JSON.parse((await page.evaluate(() => window.__prefs)).learn);
  await page.clock.runFor(60000); await send(PTS[0], 0);   // ya estás en el punto de partida
  await page.click('#bRec');
  await page.clock.runFor(300);
  log = await page.evaluate(() => window.__log);
  ok('grabar: GPS en segundo plano y pantalla de grabación', !!log.watchers[log.watchers.length - 1].opt.backgroundMessage && await page.locator('#ntop').isVisible() && /Grabando/.test(await page.locator('#nDist').innerText()));
  const spokenBefore = log.spoken.length;
  for (let i = 0; i < PTS.length; i++) {
    await page.clock.runFor(8000); await send(PTS[i]);
    if (i === sigIdx) for (let k = 0; k < 6; k++) { await page.clock.runFor(4000); await send(PTS[i], 0); }
  }
  ok('grabar: muestra distancia en vivo', /2,\d km/.test(await page.locator('#nSub').innerText()), await page.locator('#nSub').innerText());
  log = await page.evaluate(() => window.__log);
  ok('grabar: no habla (sin indicaciones)', log.spoken.length === spokenBefore);
  await page.click('#bEnd');
  await page.clock.runFor(1500);
  await page.waitForFunction(() => /Aprendí|Sin conexión|tiempo y la distancia/.test(document.getElementById('sumNote').textContent), null, { timeout: 10000 });
  const note = await page.locator('#sumNote').innerText();
  ok('grabar: resumen con lo aprendido', /Aprendí de .*ciclovía.*semáforo/.test(note), note);
  const p2 = await page.evaluate(() => window.__prefs);
  const trips2 = JSON.parse(p2.trips), sigs2 = JSON.parse(p2.sigs), learn2 = JSON.parse(p2.learn);
  ok('grabar: guarda el viaje', trips2.length === 2 && trips2[0].label === 'Grabado sin navegar' && trips2[0].fLat != null, JSON.stringify(trips2[0]));
  ok('grabar: aprende ese semáforo otra vez (2 veces)', Object.values(sigs2)[0].n === 2, JSON.stringify(sigs2));
  ok('grabar: suma metros de ciclovía', learn2.bike.cy.m > before.bike.cy.m + 1000, `${Math.round(before.bike.cy.m)} → ${Math.round(learn2.bike.cy.m)}`);
  ok('grabar: rehace el camino con puntos de paso', brReqs.some(u => (decodeURIComponent(u).match(/\|/g) || []).length >= 3), decodeURIComponent(brReqs[brReqs.length - 1] || '').slice(0, 160));
  ok('grabar: borra el borrador', p2.recDraft === 'null');
  ok('grabar: vuelve a GPS normal', !(await page.evaluate(() => window.__log)).watchers.slice(-1)[0].opt.backgroundMessage);
  ok('grabar: guarda tu camino', JSON.parse(p2.tracks || '[]').length === 1, (p2.tracks || '').slice(0, 120));
  await page.click('#sumOk');
  // planear el mismo trayecto → aparece "Tu ruta habitual"
  await send(PTS[0], 0);
  await page.click('[data-clr="from"]');
  await page.fill('#to', 'fin');
  await page.locator('#to').press('Enter');
  await page.clock.runFor(800);
  await page.click('#sug li >> nth=0');
  await page.waitForSelector('#bGo', { timeout: 10000 }); await page.clock.runFor(300);
  const rtxt = await page.locator('#routes').innerText();
  console.log('DEBUG brouter reqs tras planear:', brReqs.slice(-6).map(u => (decodeURIComponent(u).match(/\|/g) || []).length + ':' + decodeURIComponent(u).slice(31, 90)).join('\n'));
  ok('ruta habitual: aparece como opción recomendada', /Tu ruta habitual/.test(rtxt) && /Recomendada/.test(await page.locator('#routes .r').first().innerText()) && /Tu ruta habitual/.test(await page.locator('#routes .r').first().innerText()), rtxt.replace(/\s+/g, ' ').slice(0, 200));

  // scooter + grabar sin navegar: el odómetro baja la batería estimada y con la lectura de llegada aprende el consumo
  await page.click('#sumOk').catch(() => {});
  await setPg(page, 'veh'); await page.click('[data-veh="scooter"]'); await closeSet(page);
  await page.clock.runFor(60000); await send(PTS[0], 0);
  await page.click('[data-clr="to"]'); await page.clock.runFor(300); await page.click('#bRec'); await page.clock.runFor(200);
  // grabar también pregunta la batería
  await page.fill('#bsPct', '80'); await page.click('#bsGo'); await page.clock.runFor(300);
  ok('scooter grabar: pregunta la batería antes de grabar', await page.locator('#ntop').isVisible() && /Grabando/.test(await page.locator('#nDist').innerText()));
  for (let i = 0; i < PTS.length; i++) { await page.clock.runFor(6000); await send(PTS[i], 6); }
  await page.click('#bEnd'); await page.clock.runFor(1500);
  const phB = await page.getAttribute('#battB', 'placeholder');
  ok('scooter grabado: pide batería y muestra la estimada (~≈7x)', await page.locator('#battBox').isVisible() && /^≈7\d$/.test(phB), phB);
  await page.fill('#battB', '68');
  await page.click('#sumOk'); await page.clock.runFor(300);
  const lb = await page.locator('#learnBox').textContent();
  const bt = JSON.parse((await page.evaluate(() => window.__prefs)).batt || '{}').grin;
  ok('scooter: aprende el consumo (80% → 68% en ~2,4 km) y la batería queda en 68%', bt && bt.pct === 12 && bt.km > 2.2 && bt.km < 2.7 && /ahora\s*68%/.test(lb) && /Recorrido registrado/.test(lb), JSON.stringify(bt));
  await setPg(page, 'learn');
  await page.click('#bCharged');
  ok('scooter: "lo cargué al 100%"', /100%/.test(await page.locator('#learnBox').innerText()));
  await closeSet(page);
  // rayitas: con 2 rayas (≈30%) y la estimada en 100% → se corrige a 30% aproximado (no se usa para aprender)
  await page.click('[data-fav="ida"]'); await page.waitForSelector('#bGo'); await page.clock.runFor(300);
  await page.click('#bGo'); await page.clock.runFor(200);
  await page.click('[data-bars="2"]'); await page.click('#bsGo'); await page.clock.runFor(500);
  const reads = JSON.parse((await page.evaluate(() => window.__prefs)).battReads || '[]');
  ok('scooter: acepta rayitas (2 rayas ≈ 30%, aproximado)', reads.length && reads[reads.length - 1].pct === 30 && reads[reads.length - 1].aprox === 1 && await page.locator('#ntop').isVisible(), JSON.stringify(reads.slice(-2)));
  await page.click('#bEnd'); await page.clock.runFor(500); await page.click('#sumOk').catch(() => {});
  await setPg(page, 'veh'); await page.click('[data-veh="bike"]'); await closeSet(page);

  // ciclovía nueva en OSM que BRouter todavía no tiene: el tramo norte (pista) tiene una ciclovía al costado (~5 m)
  ok('pide las ciclovías actuales a OpenStreetMap al planear', OVP.calls > 0, OVP.calls + ' cuadros');
  OVP.elements = [{ type: 'way', id: 1, timestamp: '2026-10-03T12:00:00Z', tags: { highway: 'cycleway', name: 'Ciclovía Prueba Norte' }, geometry: [TURN].concat(leg2).map(p => ({ lat: p[0], lon: p[1] + 0.00005 })) },
    { type: 'way', id: 2, timestamp: '2026-01-01T12:00:00Z', tags: { highway: 'residential', name: 'Calle cruzada', 'cycleway:both': 'lane' }, geometry: [{ lat: -12.0875, lon: -77.0720 }, { lat: -12.0875, lon: -77.0680 }] }];
  await send(PTS[0], 0);
  await setPg(page, 'cyc');
  await page.click('#bCycUpd'); await page.clock.runFor(500);
  await page.waitForFunction(() => /Ciclovía Prueba Norte/.test(document.getElementById('cycBox').textContent), null, { timeout: 10000 });
  const cb = await page.locator('#cycBox').innerText();
  ok('Ajustes: lista ciclovías cercanas con tipo y fecha', /Ciclovía Prueba Norte/.test(cb) && /segregada/.test(cb) && /03\/10\/2026/.test(cb) && /04\/12\/2026/.test(cb), cb.replace(/\s+/g, ' ').slice(0, 300));
  await closeSet(page);
  await page.click('[data-fav="ida"]'); await page.waitForSelector('#bGo'); await page.clock.runFor(300);
  const r1 = await page.locator('#routes').innerText();
  const card = await page.locator('#routes .r').first().innerText();
  ok('ruta: detecta la ciclovía nueva (pista → ciclovía, 100%)', /· 100%/.test(card), card.replace(/\s+/g, ' ').slice(0, 260));
  OVP.elements = [];
  await page.screenshot({ path: path.join(__dirname, 'capturas', 'native.png') });
  // registro real 4-dic: el recálculo eligió una ruta que bajaba 200 m y regresaba por la paralela
  const vuelta = (() => {
    // se toman las funciones tal cual del index.html (viven dentro de boot(), no son globales)
    const src = require('fs').readFileSync(path.join(REPO, 'index.html'), 'utf8');
    const grab = re => src.match(re)[0];
    const fn = new Function(grab(/const R=6371000[^\n]*/) + '\n' + grab(/function dist\(a,b\)[^\n]*/) + '\n' + grab(/function doublesBack\(r\)\{[\s\S]*?\n\}/) + '\nreturn {dist,doublesBack};')();
    const mk = pts => { const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + fn.dist(pts[i - 1], pts[i])); return { pts, cum }; };
    const loop = mk([[-12.093349,-77.053547],[-12.094234,-77.054021],[-12.094987,-77.0544],[-12.095022,-77.054418],[-12.095043,-77.054303],[-12.093142,-77.053326],[-12.093033,-77.053458],[-12.092376,-77.054117],[-12.091903,-77.054841]]);
    const recta = mk([[-12.094877,-77.054924],[-12.094634,-77.055414],[-12.094190,-77.056307],[-12.093785,-77.057253],[-12.093436,-77.059164]]);
    return [fn.doublesBack(loop), fn.doublesBack(recta)];
  })();
  ok('recálculo detecta la ruta que te regresa (y no la recta)', vuelta[0] === true && vuelta[1] === false, JSON.stringify(vuelta));
  {
    const lv = (await page.evaluate(() => window.__log)).live || [];
    const st = lv.find(x => x[0] === 'start'), ups = lv.filter(x => x[0] === 'update'), fin = lv.filter(x => x[0] === 'end' && x[1]);
    ok('pantalla de bloqueo: empieza al navegar con destino y giro', !!st && st[1].dest && st[1].icon && /m|km/.test(st[1].dist), st && JSON.stringify(st[1]));
    ok('pantalla de bloqueo: se actualiza (giro a la izquierda, ciclovía/pista)', ups.some(u => u[1].icon === 'arrow.turn.up.left') && ups.some(u => u[1].lane === 'cy') && ups.some(u => u[1].lane === 'st'), ups.length + ' actualizaciones');
    const fast = ups.filter((u, i) => i && u[2] - ups[i - 1][2] < 2000 && u[1].text === ups[i - 1][1].text).length;
    ok('pantalla de bloqueo: máximo cada 2 s (salvo indicación nueva)', fast === 0, fast + ' de ' + ups.length);
    ok('pantalla de bloqueo: "Llegaste" al terminar', fin.some(f => f[1].dist === 'Llegaste' && f[1].icon === 'flag.checkered'), JSON.stringify(fin.map(f => f[1])));
    ok('pantalla de bloqueo: también al grabar', lv.some(x => x[0] === 'start' && x[1].lane === 'rec'), '');
  }
  ok('sin errores de JavaScript (app)', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// un servidor lento (8 s) no debe frenar la búsqueda: las rutas salen en ~1,5 s y se ve "buscando más opciones"
async function slow(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, geolocation: { latitude: HOME[0], longitude: HOME[1] }, permissions: ['geolocation'] });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await mockNet(page);
  await page.route(/brouter\.de\/brouter\?.*profile=trekking/, async r => { await new Promise(res => setTimeout(res, 8000)); r.fulfill({ json: brouterJson, headers: { 'access-control-allow-origin': '*' } }).catch(() => {}); });
  await page.route(/overpass-api\.de|maps\.mail\.ru|overpass\.kumi/, async r => { await new Promise(res => setTimeout(res, 8000)); r.fulfill({ json: { elements: [] } }).catch(() => {}); });
  await page.goto('file:///' + REPO + '/index.html');
  await page.waitForTimeout(1500);
  const t0 = Date.now();
  await page.click('[data-fav="ida"]');
  const sk = await page.locator('#routes .sk').count();
  await page.waitForSelector('#bGo', { timeout: 10000 });
  const ms = Date.now() - t0;
  ok('rápido: muestra rutas sin esperar al servidor lento', ms < 1500, ms + ' ms');
  ok('rápido: muestra "buscando más opciones" mientras llega el lento', await page.locator('#routes .more').isVisible());
  await page.waitForTimeout(1200);
  ok('globo con el tiempo de la ruta en el mapa', await page.locator('.rtip.on').count() === 1, await page.locator('.rtip').count() + ' globos');
  await page.waitForSelector('#routes .more', { state: 'detached', timeout: 12000 }).catch(() => {});
  ok('rápido: al llegar todas, quita "buscando más opciones"', await page.locator('#routes .more').count() === 0);
  ok('rápido: sin errores de JavaScript', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// gusto: si no sigues la ruta propuesta y haces el camino de otra opción, aprende qué te importa más
function taste() {
  const src = require('fs').readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const get = n => { const i = src.indexOf('function ' + n + '('); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; if (src[j] === '}' && !--d) break; } return src.slice(i, j + 1); };
  const f = new Function('slow', `const R=6371000,rad=x=>x*Math.PI/180;${get('dist')}${get('cumDist')}${get('segDist')}${get('voteFrom')}
    const mk=(p,min,cyc)=>({pts:p,cum:cumDist(p),min,cyc});const A=[-12.1,-77.03],N=[-12.09,-77.03],W=[-12.1,-77.04];
    const north=mk([A,N],slow?30:20,slow?.9:.1),west=mk([A,W],slow?20:30,slow?.1:.9);let navOpts={list:[north,west],chosen:north,from:0};
    const T={path:[0,1,2,3,4,5,6,7,8,9].map(k=>[-12.1,-77.03-k*.0003])};voteFrom(T);return T.votes;`);
  ok('gusto: te fuiste por la más rápida → pesa más el tiempo', f(true) === 1, String(f(true)));
  ok('gusto: te fuiste por la de más ciclovía → pesa menos el tiempo', f(false) === -1, String(f(false)));
}

// viaje real del 6-dic: la app se cerró a mitad del viaje (se perdió todo) y al abrir el GPS no respondía
async function crash(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.route(/capacitor\.js$/, r => r.fulfill({ contentType: 'application/javascript', body: '' }));
  await mockNet(page);
  await page.clock.install({ time: new Date('2026-12-06T09:00:00-05:00') });
  await page.addInitScript(() => {
    const log = window.__log = { spoken: [], watchers: [], removed: [], files: [] }; let wid = Math.floor(Math.random() * 1e6);
    const px = o => new Proxy(o, { get: (t, k) => k in t ? t[k] : k === 'then' ? undefined : async () => ({ files: [], keys: [], voices: [], remove() {} }) });
    const plugins = { Preferences: px({}), Share: px({}), Filesystem: px({ writeFile: async o => { log.files.push(o); return {}; } }), Voz: px({ speak: async o => { log.spoken.push(o.text); } }),
      BackgroundGeolocation: { addWatcher: async (opt, cb) => { const id = 'w' + (++wid); log.watchers.push({ id, opt }); window.__geoCb = cb; return id; }, removeWatcher: async ({ id }) => { log.removed.push(id); } } };
    window.Capacitor = { isNativePlatform: () => true, registerPlugin: n => plugins[n] };
  });
  const L = () => page.evaluate(() => window.__log), ls = k => page.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), k);
  const send = (p, spd = 5) => page.evaluate(([la, lo, s]) => window.__geoCb({ latitude: la, longitude: lo, accuracy: 6, speed: s, bearing: null, time: Date.now() }), [p[0], p[1], spd]);
  await page.goto('file:///' + REPO + '/www/index.html'); await page.clock.runFor(1500);
  // GPS mudo: se reinicia solo
  const w0 = (await L()).watchers.length; await page.clock.runFor(22000);
  const l1 = await L();
  ok('GPS: si no llegan posiciones se reinicia solo', l1.watchers.length > w0 && l1.removed.length > 0, w0 + ' → ' + l1.watchers.length);
  ok('GPS: acepta tu posición aunque estés quieto', l1.watchers.every(w => w.opt.stale === true && w.opt.distanceFilter === 0));
  await send(PTS[0], 0); await page.clock.runFor(500);
  await page.click('[data-fav="ida"]'); await page.waitForSelector('#bGo'); await page.clock.runFor(1500);
  await page.evaluate(() => document.getElementById('bGo').click()); await page.clock.runFor(500);
  const half = Math.floor(PTS.length / 2);
  for (let i = 0; i < half; i++) { await page.clock.runFor(8000); await send(PTS[i]); }
  // "aquí NO hay ciclovía": tocar el cartel, avanzar y volver a tocarlo
  const lane0 = await page.locator('#lane').innerText();
  await page.evaluate(() => document.getElementById('lane').click()); const lane1 = await page.locator('#lane').innerText();
  for (let i = half; i < half + 3; i++) { await page.clock.runFor(8000); await send(PTS[i]); }
  await page.evaluate(() => document.getElementById('lane').click()); await page.clock.runFor(300);
  const mp = await ls('mapa');
  ok('corregir ciclovía tocando el cartel', /Ciclovía/.test(lane0) && /Aquí NO hay/.test(lane1) && mp && Object.values(mp).length >= 2 && Object.values(mp).every(m => m[0] === 'st'), lane0 + ' → ' + lane1 + ' · ' + (mp && Object.keys(mp).length) + ' celdas');
  ok('la corrección cambia el cartel al volver a pasar', await (async () => { await page.clock.runFor(2000); await send(PTS[half + 1]); return /Sin ciclovía/.test(await page.locator('#lane').innerText()); })(), await page.locator('#lane').innerText());
  await page.clock.runFor(3000);
  const before = await ls('navDraft'), gid = await page.evaluate(() => localStorage.getItem('geoId'));
  // iOS cierra la app
  await page.reload(); await page.clock.runFor(3000);
  const l2 = await L();
  ok('cierre: al abrir sigue navegando el mismo viaje', await page.locator('#ntop').isVisible() && l2.spoken.some(t => /Sigo con tu viaje/.test(t)), l2.spoken.join(' | '));
  ok('cierre: apaga el GPS huérfano y pide uno en segundo plano', l2.removed.includes(gid) && !!l2.watchers[l2.watchers.length - 1].opt.backgroundMessage);
  for (let i = half; i < PTS.length; i++) { await page.clock.runFor(8000); await send(PTS[i]); }
  // termina a mano a unos metros del destino
  if (await page.locator('#nbot').isVisible()) await page.evaluate(() => document.getElementById('bEnd').click());
  await page.clock.runFor(4000);
  const tr = (await ls('trips'))[0], calles = await ls('calles');
  ok('cierre: el viaje completo queda guardado (antes y después)', tr && before.trip.dist > 500 && tr.dist > before.trip.dist * 1.5, before.trip.dist.toFixed(0) + ' m antes, ' + (tr && tr.dist) + ' m en total');
  ok('aprende las calles por donde pasaste', calles && Object.values(calles).filter(c => c[0] > 0).length > 30, calles && Object.keys(calles).length + ' celdas');
  ok('cierre: al terminar borra el borrador', (await ls('navDraft')) === null);
  // se cerró hace 40 min: pregunta
  before.ts = await page.evaluate(() => Date.now() - 2400000);
  await page.evaluate(([d, r]) => { localStorage.setItem('navDraft', JSON.stringify(d)); localStorage.setItem('navRoute', JSON.stringify(r)); }, [before, { pts: PTS, cum: PTS.map((_, i) => i * 50), len: PTS.length * 50, man: [], runs: null, nodes: null, label: 'x' }]);
  await page.reload(); await page.clock.runFor(3000);
  ok('cierre viejo: pregunta si continuar o guardar', await page.locator('#resSheet').isVisible(), await page.locator('#resNote').innerText());
  await page.evaluate(() => document.getElementById('resEnd').click()); await page.clock.runFor(500);
  ok('cierre viejo: guarda lo recorrido', /a medias/.test((await ls('trips'))[0].to) && (await ls('navDraft')) === null);
  ok('cierre: sin errores de JavaScript', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

async function web(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, geolocation: { latitude: HOME[0], longitude: HOME[1] }, permissions: ['geolocation'] });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await mockNet(page);
  await page.goto('file:///' + REPO + '/index.html');
  await page.waitForTimeout(1500);
  await page.click('[data-fav="ida"]');
  await page.waitForSelector('#bGo', { timeout: 10000 });
  await page.click('#bGo');
  await page.waitForTimeout(800);
  ok('web: navegación arranca', await page.locator('#ntop').isVisible());
  for (const i of [3, 6, 9]) { await ctx.setGeolocation({ latitude: PTS[i][0], longitude: PTS[i][1] }); await page.waitForTimeout(400); }
  await page.click('#bEnd');
  await page.click('#sumOk').catch(() => {});
  await setPg(page, 'voz');
  ok('web: "modo música" visible', await page.locator('#bMusicMode').isVisible());
  await closeSet(page);
  ok('web: sin errores de JavaScript', errors.length === 0, errors.join(' | '));
  // importar la copia en la web (paso de la PWA a la app y viceversa)
  await page.click('#sumOk').catch(() => {});
  const backup = JSON.stringify({ app: 'CicloLima', v: 1, date: new Date().toISOString(), data: { trips: [{ to: 'X', time: 900, dist: 3000, date: 1, veh: 'bike' }], learn: { bike: { cy: { m: 5000, s: 1000 }, st: { m: 0, s: 0 }, walk: { m: 0, s: 0 }, sig: { n: 0, s: 0 } } } } });
  page.once('dialog', dlg => dlg.accept());
  await page.setInputFiles('#fImport', { name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(backup) });
  await page.waitForTimeout(2000);
  ok('web: restaurar copia', /18,0 km\/h/.test(await page.locator('#learnBox').textContent()), await page.locator('#learnBox').textContent());
  await ctx.close();
}

// base de fotos: lo no visto en fotos sale como "posible ciclovía"; tu corrección manda; las agregadas cuentan como ciclovía
async function fotosT(browser) {
  const fs = require('fs'), srv = require('http').createServer((q, s) => { const f = REPO + '/www' + (q.url.split('?')[0] === '/' ? '/index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { s.statusCode = 404; return s.end(); } s.setHeader('content-type', f.endsWith('.html') ? 'text/html' : f.endsWith('.json') ? 'application/json' : 'application/octet-stream'); s.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const url = 'http://127.0.0.1:' + srv.address().port + '/';
  const area = [-12.3, -77.2, -11.8, -76.8], half = Math.floor(leg1.length / 2), errors = [];
  const abrir = async json => {
    FOT.json = json; const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, geolocation: { latitude: HOME[0], longitude: HOME[1] }, permissions: ['geolocation'] });
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message)); await page.route(/capacitor\.js$/, r => r.fulfill({ contentType: 'application/javascript', body: '' })); await mockNet(page);
    await page.addInitScript(() => { window.__say = []; const o = speechSynthesis.speak.bind(speechSynthesis); speechSynthesis.speak = u => { window.__say.push(u.text); o(u); }; });
    return { ctx, page };
  };
  const ir = async page => { await page.goto(url); await page.waitForTimeout(1200); await page.click('[data-fav="ida"]'); await page.waitForSelector('#bGo', { timeout: 10000 }); await page.waitForTimeout(1200); await page.click('#bGo'); await page.waitForTimeout(700); };
  const cartel = async (ctx, page, i) => { await ctx.setGeolocation({ latitude: PTS[i][0], longitude: PTS[i][1] }); await page.waitForTimeout(700); return page.locator('#lane').innerText(); };
  try {
    // primera mitad vista en fotos, segunda no
    let { ctx, page } = await abrir({ meses: { '2025-07': celdas(leg1.slice(0, half + 1)) }, extra: [], area }); await ir(page);
    const a = await cartel(ctx, page, 4), b = await cartel(ctx, page, half + 6);
    ok('fotos: la parte vista sale como ciclovía', /Ciclovía/.test(a) && !/Posible/.test(a), a);
    ok('fotos: la parte sin confirmar sale como posible', /Posible ciclovía/.test(b), b);
    // tu corrección manda
    await ctx.close(); ({ ctx, page } = await abrir({ meses: {}, extra: [], area }));
    const cs = celdas(leg1), mio = {}; for (let i = 0; i < cs.length; i += 2) mio[cs[i] + ',' + cs[i + 1]] = ['cy', 90, Date.now()];
    await page.addInitScript(m => localStorage.setItem('mapa', m), JSON.stringify(mio)); await ir(page); const c = await cartel(ctx, page, half + 6);
    ok('fotos: si tú confirmaste la ciclovía, ya no es posible', /Ciclovía/.test(c) && !/Posible/.test(c), c);
    await ctx.close();
    // nada visto: avisa al empezar
    ({ ctx, page } = await abrir({ meses: {}, extra: [], area })); await ir(page);
    const s = await page.evaluate(() => window.__say.join(' | ')); ok('fotos: la voz dice "una posible ciclovía" al empezar', /Empiezas por una posible ciclovía/.test(s), s); await ctx.close();
    // ciclovía agregada que OpenStreetMap no tiene: se usa en la ruta
    OVP.elements = [{ type: 'way', id: 1, tags: { highway: 'cycleway', name: 'Prueba' }, geometry: leg1.map(p => ({ lat: p[0], lon: p[1] })) }];
    ({ ctx, page } = await abrir({ meses: { '2025-11': celdas(PTS) }, extra: [{ n: 'Agregada', ts: '2025-11', g: [TURN, END] }], area })); await ir(page);
    const e = await cartel(ctx, page, leg1.length + 5); ok('fotos: la ciclovía agregada cuenta en la ruta', /Ciclovía/.test(e) && !/Sin|Posible/.test(e), e);
    OVP.elements = []; await ctx.close();
    // archivo de verdad
    ({ ctx, page } = await abrir(null)); await page.unroute(/ciclovias-fotos.json/); await page.goto(url); await page.waitForTimeout(1200);
    const n = await page.evaluate(async () => { const j = await (await fetch('ciclovias-fotos.json')).json(); return [Object.values(j.meses).reduce((a, m) => a + m.length / 2, 0), j.extra.length]; }); ok('fotos: la base real va en la app', n[0] > 6000 && n[1] === 3, JSON.stringify(n)); await ctx.close();
    ok('fotos: sin errores de JavaScript', errors.length === 0, errors.join(' | '));
  } finally { FOT.json = null; OVP.elements = []; srv.close(); }
}

// app inteligente: sugiere a dónde vas por tu historial, graba sola al detectar que vas en bici, y muestra tus costumbres
async function smart(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.route(/capacitor\.js$/, r => r.fulfill({ contentType: 'application/javascript', body: '' }));
  await mockNet(page);
  await page.clock.install({ time: new Date('2026-12-15T08:05:00-05:00') });   // martes 8:05
  const WORK = [-12.0921, -77.0243];
  const seedTrips = ['2026-12-14', '2026-12-11', '2026-12-10', '2026-12-09'].map(d => ({ to: 'Huawei · Torre Begonias 415', time: 1920, dist: 7400, date: +new Date(d + 'T08:42:00-05:00'), veh: 'bike', label: 'Grabado sin navegar', fLat: HOME[0], fLon: HOME[1], tLat: WORK[0], tLon: WORK[1] }));
  await page.addInitScript(tr => {
    const log = window.__log = { spoken: [], watchers: [] }; const prefs = { trips: tr };
    const px = o => new Proxy(o, { get: (t, k) => k in t ? t[k] : k === 'then' ? undefined : async () => ({ files: [], keys: [], voices: [], remove() {} }) });
    const plugins = { Preferences: { keys: async () => ({ keys: Object.keys(prefs) }), get: async ({ key }) => ({ value: prefs[key] ?? null }), set: async ({ key, value }) => { prefs[key] = value; } },
      Share: px({}), Filesystem: px({}), Voz: px({ speak: async o => { log.spoken.push(o.text); } }),
      BackgroundGeolocation: { addWatcher: async (opt, cb) => { log.watchers.push({ opt }); window.__geoCb = cb; return 'w' + log.watchers.length; }, removeWatcher: async () => {} } };
    window.Capacitor = { isNativePlatform: () => true, registerPlugin: n => plugins[n] };
  }, JSON.stringify(seedTrips));
  const send = (p, spd = 5) => page.evaluate(([la, lo, s]) => window.__geoCb({ latitude: la, longitude: lo, accuracy: 6, speed: s, bearing: null, time: Date.now() }), [p[0], p[1], spd]);
  await page.goto('file:///' + REPO + '/www/index.html'); await page.clock.runFor(1500);
  await send(HOME, 0); await page.clock.runFor(500);
  const card = async () => (await page.locator('#predict').isVisible()) ? (await page.locator('#predict').innerText()).replace(/\s+/g, ' ') : '(oculta)';
  const c1 = await card();
  ok('sugerencia: a las 8 desde Casa propone ir al Trabajo', /¿Vas a Trabajo\?/.test(c1) && /Sueles ir a esta hora/.test(c1), c1);
  ok('sugerencia: con tu tiempo real (32 min) y la hora de llegada', /~32 min · llegas/.test(c1), c1);
  ok('sugerencia: también deja solo grabar', /solo grabar/.test(c1) && await page.locator('#prRec').isVisible(), c1);
  await page.click('#prGo'); await page.waitForSelector('#bGo', { timeout: 10000 });
  ok('sugerencia: al tocarla arma la ruta al Trabajo', /Huawei/.test(await page.inputValue('#to')) && !(await page.locator('#predict').isVisible()));
  await page.click('[data-clr="to"]'); await page.clock.runFor(300);
  ok('sugerencia: vuelve al borrar el destino', /Trabajo/.test(await card()));
  // de noche desde el Trabajo, sin historial de vuelta: propone Casa por costumbre
  // (se prueba la función directamente para no mover el reloj)
  const night = await page.evaluate(() => { const p = predictDest(new Date('2026-12-15T19:10:00-05:00').getTime(), [-12.0921, -77.0243]); return p && p.short; });
  ok('sugerencia: de noche desde el Trabajo propone Casa', night === 'Casa', String(night));
  const sat = await page.evaluate(() => { const p = predictDest(new Date('2026-12-19T08:05:00-05:00').getTime(), [-12.0900, -77.0860]); return p ? p.short : null; });
  ok('sugerencia: un sábado sin costumbre no inventa', sat === null, String(sat));
  // auto o bus (más de 40 km/h): no graba
  for (let i = 0; i < 8; i++) { await page.clock.runFor(4000); await send(PTS[i * 3], 14); }
  ok('detección: en auto o bus no empieza a grabar', !(await page.locator('#ntop').isVisible()));
  await send(PTS[0], 0); await page.clock.runFor(2000);
  // vas en bici: a los ~40 s empieza a grabar sola
  let started = -1;
  for (let i = 1; i < PTS.length; i++) { await page.clock.runFor(8000); await send(PTS[i]); if (started < 0 && await page.locator('#ntop').isVisible()) started = i; }
  ok('detección: en bici empieza a grabar sola', started > 0 && started <= 8 && /Grabando/.test(await page.locator('#nDist').innerText()), 'punto ' + started);
  ok('detección: avisa con la voz que empezó a grabar', (await page.evaluate(() => window.__log.spoken.join(' '))).includes('Grabo tu viaje'));
  ok('detección: cuenta desde que empezaste a moverte', /2,\d km/.test(await page.locator('#nSub').innerText()), await page.locator('#nSub').innerText());
  await page.evaluate(() => document.getElementById('bEnd').click()); await page.clock.runFor(1500);
  await page.waitForFunction(() => /Guardado|no lo usé/.test(document.getElementById('sumNote').textContent), null, { timeout: 10000 });
  const tr = await page.evaluate(() => JSON.parse(localStorage.getItem('trips'))[0]);
  ok('detección: guarda el viaje grabado solo', tr && tr.label === 'Grabado sin navegar' && tr.dist > 2000, JSON.stringify(tr).slice(0, 160));
  await page.click('#sumOk').catch(() => {});
  await setPg(page, 'learn');
  const lb = (await page.locator('#learnBox').innerText()).replace(/\s+/g, ' ');
  ok('costumbres: a qué hora sales y cuánto tardas al Trabajo', /Ida al trabajo sales ~8:10 · 32 min \(mejor 32\)/.test(lb), lb.slice(0, 220));
  ok('costumbres: viajes de los últimos 7 días', /Últimos 7 días 5 viajes/.test(lb), lb.slice(0, 300));
  await page.click('#bAutoRec'); await closeSet(page);
  ok('detección: se puede apagar', (await page.evaluate(() => localStorage.getItem('autoRec'))) === 'false');
  ok('inteligente: sin errores de JavaScript', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// asistente de voz: micrófono y Apple Intelligence simulados (en el iPhone los da Escucha.swift)
async function vozT(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.route(/capacitor\.js$/, r => r.fulfill({ contentType: 'application/javascript', body: '' }));
  await mockNet(page);
  await page.clock.install({ time: new Date('2026-12-16T08:05:00-05:00') });
  await page.addInitScript(() => {
    const log = window.__log = { spoken: [], ai: [], siri: [] }; window.__heard = [];
    const prefs = {};
    const px = o => new Proxy(o, { get: (t, k) => k in t ? t[k] : k === 'then' ? undefined : async () => ({ files: [], keys: [], voices: [], remove() {} }) });
    const plugins = { Preferences: { keys: async () => ({ keys: Object.keys(prefs) }), get: async ({ key }) => ({ value: prefs[key] ?? null }), set: async ({ key, value }) => { prefs[key] = value; } },
      Share: px({}), Filesystem: px({}),
      Voz: px({ speak: async o => { log.spoken.push(o.text); }, stop: async () => {}, addListener: async (ev, cb) => { if (ev === 'siri') window.__siri = cb; return { remove: async () => {} }; },
        siriReply: async o => { log.siri.push(o); },
        listen: async () => ({ text: window.__heard.shift() || '' }), stopListen: async () => {}, aiStatus: async () => ({ ok: true }),
        ai: async ({ instructions, prompt }) => {
          log.ai.push(prompt);
          if (/búsqueda de lugares/.test(instructions)) return { text: '{"buscar":"café","cerca":"ruta"}' };
          if (/compañero de ciclismo/.test(instructions)) return { text: 'Buen viaje: fuiste a buen ritmo y casi no te detuviste.' };
          if (/clima/.test(prompt)) return { text: 'Claro: {"accion":"pregunta","lugar":"","respuesta":"No tengo datos del clima, pero lleva casaca por si acaso."}' };
          return { text: '{"accion":"nada"}' };
        } }),
      BackgroundGeolocation: { addWatcher: async (opt, cb) => { window.__geoCb = cb; return 'w1'; }, removeWatcher: async () => {} } };
    window.Capacitor = { isNativePlatform: () => true, registerPlugin: n => plugins[n] };
  });
  const send = (p, spd = 5) => page.evaluate(([la, lo, s]) => window.__geoCb({ latitude: la, longitude: lo, accuracy: 6, speed: s, bearing: null, time: Date.now() }), [p[0], p[1], spd]);
  const spoken = () => page.evaluate(() => window.__log.spoken.join(' | '));
  const talk = async t => { await page.evaluate(t => { window.__heard.push(t); const b = document.getElementById('bMic'); (b.offsetParent ? b : document.getElementById('bMicHome')).click(); }, t); for (let i = 0; i < 6; i++) { await page.clock.runFor(200); await page.waitForTimeout(30); } };
  await page.goto('file:///' + REPO + '/www/index.html'); await page.clock.runFor(1500);
  await send(HOME, 0); await page.clock.runFor(500);
  // cerrar la sugerencia para que no interfiera
  await setPg(page, ''); ok('voz: Ajustes muestra Apple Intelligence lista', /Lista/.test(await page.locator('#iaState').innerText()), await page.locator('#iaState').innerText()); await closeSet(page);
  // «llévame al trabajo»: arma la ruta y empieza sola
  await talk('Llévame al trabajo');
  for (let i = 0; i < 40 && !(await page.locator('#ntop').isVisible()); i++) { await page.clock.runFor(250); await page.waitForTimeout(60); }
  ok('voz: «llévame al trabajo» arma la ruta y empieza a navegar', await page.locator('#ntop').isVisible() && /Huawei/.test(await page.inputValue('#to')), await spoken());
  ok('voz: botón de micrófono visible al navegar', await page.locator('#bMic').isVisible());
  for (let i = 0; i < 4; i++) { await page.clock.runFor(8000); await send(PTS[i]); }
  await talk('¿Cuánto me falta?');
  ok('voz: «cuánto me falta» responde con distancia y hora', /Te faltan .* Llegas a las/.test(await spoken()), (await spoken()).slice(-160));
  // Siri con AirPods: «Oye Siri, CicloLima cuánto me falta» → contesta Siri (la voz de la app no lo repite)
  await page.evaluate(() => window.__siri({ id: 's1', cmd: 'eta', text: '' })); for (let i = 0; i < 4; i++) { await page.clock.runFor(200); await page.waitForTimeout(30); }
  const sr = await page.evaluate(() => window.__log.siri), nT = (await spoken()).split('Te faltan').length - 1;
  ok('Siri: «CicloLima cuánto me falta» lo contesta Siri por los AirPods', sr.length === 1 && sr[0].id === 's1' && /Te faltan/.test(sr[0].text) && nT === 1, JSON.stringify(sr));
  await page.evaluate(() => window.__siri({ id: 's2', cmd: 'hablar', text: 'repite' })); for (let i = 0; i < 4; i++) { await page.clock.runFor(200); await page.waitForTimeout(30); }
  const sr2 = await page.evaluate(() => window.__log.siri);
  ok('Siri: «hablar con CicloLima» → lo que digas pasa por el asistente', sr2.length === 2 && sr2[1].id === 's2' && sr2[1].text.length > 3, JSON.stringify(sr2));
  await talk('aquí hay semáforo');
  ok('voz: sin modo desarrollador no entrena', /activa el modo desarrollador/.test(await spoken()));
  await page.evaluate(() => document.getElementById('bDev').click());
  for (let i = 4; i < 6; i++) { await page.clock.runFor(8000); await send(PTS[i]); }
  await talk('Aquí hay ciclovía');
  for (let i = 6; i < 12; i++) { await page.clock.runFor(8000); await send(PTS[i]); }
  await talk('aquí no hay ciclovía');
  const mp = await page.evaluate(() => JSON.parse(localStorage.getItem('mapa') || '{}'));
  ok('voz dev: «aquí hay ciclovía» … «aquí no hay» guarda el tramo en tu mapa', Object.values(mp).filter(m => m[0] === 'cy').length >= 4 && /aquí termina la ciclovía/.test(await spoken()), Object.keys(mp).length + ' celdas');
  await page.clock.runFor(8000); await send(PTS[12]);
  await talk('Aquí hay un semáforo');
  const sm = await page.evaluate(() => JSON.parse(localStorage.getItem('semMio') || '{}'));
  ok('voz dev: «aquí hay un semáforo» queda guardado', Object.values(sm).some(v => v[0] === 1) && /Anotado: aquí hay semáforo/.test(await spoken()), JSON.stringify(sm));
  await talk('oye qué tal el clima hoy');
  ok('voz: lo que no es frase fija lo entiende Apple Intelligence', /No tengo datos del clima/.test(await spoken()), (await spoken()).slice(-120));
  for (let i = 13; i < PTS.length; i++) { await page.clock.runFor(8000); await send(PTS[i]); }
  await page.clock.runFor(4000); await send(END, 0); await page.clock.runFor(4000);
  for (let i = 0; i < 20 && !(await page.locator('#sumAI').isVisible()); i++) { await page.clock.runFor(300); await page.waitForTimeout(60); }
  ok('IA: comentario del viaje al llegar', await page.locator('#sumSheet').isVisible() && /buen ritmo/.test(await page.locator('#sumAI').innerText()), await page.locator('#sumAI').innerText().catch(() => ''));
  const ap = await page.evaluate(() => window.__log.ai.filter(p => /Tiempo detenido/.test(p))[0] || '');
  ok('IA: el comentario usa tus datos reales', /Distancia: 2,\d km|Distancia: 2\.\d km/.test(ap) && /Velocidad media/.test(ap), ap.replace(/\n/g, ' · ').slice(0, 200));
  await page.click('#sumOk');
  // búsqueda con lenguaje normal
  await page.click('#to'); await page.fill('#to', 'un café en el camino al trabajo'); await page.clock.runFor(400);
  for (let i = 0; i < 20 && !/Busco/.test(await page.locator('#sug').innerText()); i++) { await page.clock.runFor(200); await page.waitForTimeout(60); }
  ok('IA: «un café en el camino al trabajo» busca café cerca de tu ruta', /Busco «café» cerca de tu ruta/.test(await page.locator('#sug').innerText()), (await page.locator('#sug').innerText()).slice(0, 120));
  ok('voz: sin errores de JavaScript', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

const mejoras = require('./mejoras.js')({ mockNet, ok, setPg, closeSet, HOME, END, PTS, REPO });
const gradasT = require('./gradas.js')({ mockNet, ok, HOME, END, PTS, REPO, GRA });
const preguntasT = require('./preguntas.js')({ mockNet, ok, HOME, PTS, REPO });

(async () => {
  const only = process.argv[2];   // node pruebas/test.js mejoras → solo esa parte
  const browser = await chromium.launch({ channel: 'msedge' });
  if (only) { try { await ({ mejoras, gradasT, preguntasT, vozT, smart, native, web, crash, fotosT, slow })[only](browser); } catch (e) { ok(only + ' terminó sin excepción', false, e.message); } }
  else {
  try { await mejoras(browser); } catch (e) { ok('prueba de mejoras terminó sin excepción', false, e.message); }
  try { await gradasT(browser); } catch (e) { ok('prueba de gradas terminó sin excepción', false, e.message); }
  try { await preguntasT(browser); } catch (e) { ok('prueba de preguntas terminó sin excepción', false, e.message); }
  try { await vozT(browser); } catch (e) { ok('prueba de voz terminó sin excepción', false, e.message); }
  try { await smart(browser); } catch (e) { ok('prueba inteligente terminó sin excepción', false, e.message); }
  try { await native(browser); } catch (e) { ok('prueba app terminó sin excepción', false, e.message); }
  try { await web(browser); } catch (e) { ok('prueba web terminó sin excepción', false, e.message); }
  try { taste(); } catch (e) { ok('prueba de gusto terminó sin excepción', false, e.message); }
  try { await crash(browser); } catch (e) { ok('prueba de cierre terminó sin excepción', false, e.message); }
  try { await fotosT(browser); } catch (e) { ok('prueba de fotos terminó sin excepción', false, e.message); }
  try { await slow(browser); } catch (e) { ok('prueba servidor lento terminó sin excepción', false, e.message); }
  }
  await browser.close();
  for (const r of results) console.log(r[0], '-', r[1], r[2] ? '  [' + String(r[2]).slice(0, 300) + ']' : '');
  console.log(results.filter(r => r[0] !== 'OK ').length ? 'HAY FALLAS' : 'TODO OK');
})();
