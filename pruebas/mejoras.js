// Pruebas de las mejoras del 16-dic: estacionamiento, salir más tarde, batería, tarjetas, llegada y registro de toda la app.
// Las llama test.js (todas, o solo estas: node pruebas/test.js mejoras)
module.exports = ({ mockNet, ok, setPg, closeSet, HOME, END, PTS, REPO }) => async browser => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.route(/capacitor\.js$/, r => r.fulfill({ contentType: 'application/javascript', body: '' }));
  await mockNet(page);
  const PK = [-12.0850, -77.0712];   // ~130 m al oeste del mall
  const cors = { 'access-control-allow-origin': '*' };
  const brReqs = []; page.on('request', r => { if (/brouter\.de\/brouter\?/.test(r.url())) brReqs.push(decodeURIComponent(r.url())); });
  await page.route(/photon\.komoot\.io\/api\/\?q=mall/, r => r.fulfill({ json: { features: [{ geometry: { coordinates: [END[1], END[0]] }, properties: { name: 'Mall de Prueba', osm_key: 'shop' } }] }, headers: cors }));
  await page.route(/photon\.komoot\.io\/reverse/, r => r.fulfill({ json: { features: [
    { geometry: { coordinates: [END[1] + 0.0005, END[0]] }, properties: { osm_key: 'amenity', osm_value: 'parking' } },
    { geometry: { coordinates: [PK[1], PK[0]] }, properties: { osm_key: 'amenity', osm_value: 'bicycle_parking' } }] }, headers: cors }));
  await page.clock.install({ time: new Date('2026-12-16T09:00:00-05:00') });
  await page.addInitScript(() => {
    const log = window.__log = { spoken: [], files: [], shares: 0 }; window.__heard = [];
    const at = t => new Date(t).getTime();
    const trips = [{ to: 'Huawei', time: 1796, dist: 8450, date: at('2026-12-16T08:58:00-05:00'), veh: 'scooter', label: 'Tu ruta habitual', fLat: -12.2, fLon: -77.0, tLat: -12.21, tLon: -77.01 }];
    const prefs = { vehicle: '"scooter"', scoId: '"grin"', devMode: 'true', voiceCfg: '{"id":"compact.Paulina","rate":1,"progress":true}', odo: '{"grin":8.45}', trips: JSON.stringify(trips),
      battReads: JSON.stringify([{ t: at('2026-12-16T08:28:00-05:00'), pct: 100, sco: 'grin', km: 0 }]),
      tod: JSON.stringify({ 'scooter:am': { n: 5, r: 1.4, l: [1.4, 1.4, 1.4] }, 'scooter:dia': { n: 5, r: 1, l: [1, 1, 1] } }) };
    const px = o => new Proxy(o, { get: (t, k) => k in t ? t[k] : k === 'then' ? undefined : async () => ({ files: [], keys: [], voices: [], remove() {} }) });
    const plugins = { Preferences: { keys: async () => ({ keys: Object.keys(prefs) }), get: async ({ key }) => ({ value: prefs[key] ?? null }), set: async ({ key, value }) => { prefs[key] = value; } },
      Share: px({ share: async () => { log.shares++; } }), Filesystem: px({ writeFile: async o => { log.files.push(o); return { uri: 'file:///x/' + o.path }; } }),
      Voz: px({ voices: async () => ({ voices: [{ id: 'compact.Paulina', name: 'Paulina', lang: 'es-MX', q: 'default' }, { id: 'enhanced.Paulina', name: 'Paulina (mejorada)', lang: 'es-MX', q: 'enhanced' }] }), speak: async o => { log.spoken.push(o.text); }, aiStatus: async () => ({ ok: false, why: '' }), addListener: async () => ({ remove: async () => {} }),
        listen: async () => { const t = window.__heard.shift(); if (t === 'FALLA') { const e = new Error('No se pudo usar el micrófono'); e.code = '1:formato CicloLima 2 [BluetoothHFP]'; throw e; } return { text: t || '' }; } }),
      BackgroundGeolocation: { addWatcher: async (opt, cb) => { window.__geoCb = cb; return 'w1'; }, removeWatcher: async () => {} } };
    window.Capacitor = { isNativePlatform: () => true, registerPlugin: n => plugins[n] };
  });
  const send = (p, spd = 5) => page.evaluate(([la, lo, s]) => window.__geoCb({ latitude: la, longitude: lo, accuracy: 6, speed: s, bearing: null, time: Date.now() }), [p[0], p[1], spd]);
  const spoken = () => page.evaluate(() => window.__log.spoken.join(' | '));
  const wait = async (n = 6) => { for (let i = 0; i < n; i++) { await page.clock.runFor(200); await page.waitForTimeout(40); } };
  const talk = async t => { await page.evaluate(t => { window.__heard.push(t); const b = document.getElementById('bMic'); (b.offsetParent ? b : document.getElementById('bMicHome')).click(); }, t); await wait(); };
  const ls = k => page.evaluate(k => JSON.parse(localStorage.getItem(k)), k);
  const txt = async s => (await page.locator(s).first().innerText({ timeout: 2000 }).catch(() => '')).replace(/\s+/g, ' ');
  const cap = n => page.screenshot({ path: __dirname + '/capturas/' + n + '.png' });
  await page.goto('file:///' + REPO + '/www/index.html'); await page.clock.runFor(1500);
  await send(HOME, 0); await page.clock.runFor(500);

  ok('voz: usa la versión mejorada del mismo locutor', (await ls('voiceCfg')).id === 'enhanced.Paulina', JSON.stringify(await ls('voiceCfg')));
  // batería: el viaje de hoy ya aparece; escribir la llegada calibra
  await setPg(page, 'veh');
  const bh = await txt('#battHist');
  ok('batería: el viaje de hoy aparece con 100% de salida', /8,[45] km/.test(bh) && /saliste con 100%/.test(bh), bh);
  await page.fill('[data-bh="0"]', '70'); await page.locator('[data-bh="0"]').dispatchEvent('change'); await wait(2);
  const b1 = await ls('batt'), bs = await txt('#battSum');
  ok('batería: con la llegada aprende (30% en 8,5 km) y lo explica', b1 && b1.grin.pct === 30 && b1.grin.m.length === 1 && /3,5% por km/.test(bs) && /Medido con 1 viaje/.test(bs), bs);
  await page.locator('#battHist').scrollIntoViewIfNeeded(); await cap('bateria');
  await closeSet(page);

  // destino mall: la ruta va al estacionamiento de bicis
  await page.fill('#to', 'mall'); await page.locator('#to').press('Enter'); await wait(8);
  await page.click('#sug li >> nth=0'); await wait(14);
  const pk = await txt('.park');
  ok('estacionamiento: en un mall te lleva al de bicicletas', /Estacionamiento de bicicletas/.test(pk) && /a 130 m de Mall/.test(pk) && brReqs.some(u => u.includes('|-77.071200,-12.085000')), pk + ' ' + brReqs.slice(-1));
  const card = await txt('#routes .r');
  ok('tarjeta: solo minutos, km, llegada, ciclovía y batería', /min/.test(card) && /km · llegas/.test(card) && /de ciclovía · \d+%/.test(card) && /llegas con ~\d+%/.test(card) && !/ Wh|S\/|semáforos|idas y vueltas/.test(card), card);
  ok('tarjeta: dice por qué la recomienda', /Recomendada para ti/.test(card) && /sin gradas/i.test(card), card);
  const over = await page.evaluate(() => [...document.querySelectorAll('#routes .r,#routes .bnow,#routes .park,#routes .dep')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.className));
  ok('tarjeta: los textos entran en la pantalla', over.length === 0, over.join());
  await cap('rutas');

  // salir más tarde (a esta hora suele tardar 40% más; desde las 10, normal)
  const tip = await txt('.deptip');
  ok('salir más tarde: avisa cuándo conviene', /Si sales a las 10:00/.test(tip) && /min menos/.test(tip), tip);
  const rd1 = await txt('#routes .rtop');
  await page.click('[data-dep="60"]'); await wait(2);
  const rd2 = await txt('#routes .rtop');
  ok('salir más tarde: recalcula tiempo y llegada', parseInt(rd2) < parseInt(rd1) && /llegas 10:/.test(rd2), rd1 + ' → ' + rd2);
  await page.fill('#depT', '18:30'); await page.locator('#depT').dispatchEvent('change'); await wait(2);
  ok('salir más tarde: hora a mano', /llegas 06:3\d p/.test(await txt('#routes .rtop')), await txt('#routes .rtop'));
  await page.click('[data-dep="0"]'); await wait(1);
  await page.click('[data-door="1"]'); await wait(14);
  ok('estacionamiento: se puede ir a la puerta', /directo a la puerta/.test(await txt('.park')), await txt('.park'));

  // navegar; al lado del destino y fuera de ruta no recalcula: dice dónde queda
  await page.click('#bGo'); await wait(1); await page.click('#bsSkip'); await wait(3);
  ok('voz: hora natural, sin «a. m.»', /Llegada estimada a las 9:\d\d\./.test(await spoken()) && !/a\. m/.test(await spoken()), (await spoken()).slice(0, 140));
  for (let i = 0; i < PTS.length - 5; i++) { await page.clock.runFor(8000); await send(PTS[i]); }
  const n0 = brReqs.length;
  for (let i = 0; i < 5; i++) { await page.clock.runFor(3000); await send([-12.0858 + i * 0.0001, -77.0706]); }
  await wait(2);
  ok('llegada: al lado del destino no recalcula y dice dónde queda', brReqs.length === n0 && /Tu destino está a \d+ metros/.test(await spoken()) && !/Recalculando/.test(await spoken()), (await spoken()).slice(-200));
  await cap('cerca');
  await talk('¿Cuánta batería me queda?');
  ok('voz: «cuánta batería me queda»', /Calculo \d+ por ciento\. Llegas con/.test(await spoken()), (await spoken()).slice(-100));
  await talk('FALLA');
  await page.click('#bEnd'); await wait(6);
  ok('batería: al llegar la pide', await page.locator('#battBox').isVisible() && /¿Con cuánta batería llegaste\?/.test(await txt('#battT')), await txt('#battT'));
  await cap('resumen');
  const ll = await ls('llegadas');
  ok('llegada: guarda dónde terminaste de verdad', ll && ll[0] && ll[0].e.length === 1, JSON.stringify(ll));
  await page.fill('#battB', '62'); await page.click('#sumOk'); await wait(2);
  const bl = await ls('battLog');
  ok('batería: registro de salida, llegada y cálculo del viaje', bl[0].b === 62 && bl[0].est != null && bl.length === 2, JSON.stringify(bl[0]));
  ok('batería: el viaje queda en su trayecto (de dónde a dónde)', !!bl[0].tk && bl[0].tk.includes('>'), JSON.stringify(bl[0]));
  const tkr = await page.evaluate(sco => { const x = { sco, tk: 'home>work', a: 100, b: 76, km: 8.7, t: 1 }; battLearnTk(x); battLearnTk(x); const r1 = tkRate(sco, 'home>work');
    battLearnTk({ sco, tk: 'home>work', a: 100, b: 78, km: 8.6, t: 2 }); battLearnTk({ sco, tk: 'home>work', a: 100, b: 99, km: 8.6, t: 3 }); const r2 = tkRate(sco, 'home>work');
    return { n1: r1.n, n2: r2.n, pct: +r2.pct.toFixed(2) }; }, bl[0].sco);
  ok('batería: aprende cuánto gasta cada trayecto (una vez por viaje, sin datos imposibles)', tkr.n1 === 1 && tkr.n2 === 2 && Math.abs(tkr.pct - 2.66) < 0.02, JSON.stringify(tkr));
  const reg = await page.evaluate(() => { const f = window.__log.files.filter(f => /^registros/.test(f.path)).slice(-1)[0]; return JSON.parse(f.data); });
  ok('registro del viaje: batería y fallo del micrófono con detalle', reg.bateriaViaje && reg.bateriaViaje.llegada === 62 && reg.ev.some(e => e[1] === 'mic-falla' && /BluetoothHFP/.test(e[2].detalle)), JSON.stringify(reg.bateriaViaje));
  await talk('batería 55');
  ok('voz: «batería 55» la anota', /Anotado: batería 55 por ciento/.test(await spoken()) && (await ls('battReads')).slice(-1)[0].pct === 55, (await spoken()).slice(-80));

  // «O ciclovía»: se cortó el comienzo → pregunta, y «no» lo resuelve
  await talk('O ciclovía');
  ok('voz: si se cortó la frase, pregunta en vez de adivinar', /¿Hay o no hay ciclovía aquí\?/.test(await spoken()), (await spoken()).slice(-90));
  await talk('No');
  ok('voz: «no» responde la duda', (await page.clock.runFor(21000), (await ls('alog')).filter(e => e[1] === 'voz-cmd').slice(-1)[0][2].a) === 'nocyc');
  await page.evaluate(() => { const f = document.getElementById('lane'); if (f) f.click(); });
  // va por su propio camino: deja de dar giros
  await send(HOME, 0); await wait(3);
  await page.fill('#to', 'mall'); await page.locator('#to').press('Enter'); await wait(8);
  await page.click('#sug li >> nth=0'); await wait(14);
  await page.click('#bGo'); await wait(1);
  await page.click('#bsFull'); await wait(3);
  ok('batería: un toque para «cargado al 100%»', (await ls('battReads')).slice(-1)[0].pct === 100);
  for (let i = 0; i < 60; i++) { await page.clock.runFor(4000); await send([HOME[0] + 0.0012 + i * 0.00003, HOME[1] + 0.001 + i * 0.00002]); await page.waitForTimeout(15); }
  const sl = await spoken();
  ok('recálculo: si vas por tu camino, lo dice una vez y se calla', (sl.match(/Veo que vas por tu propio camino/g) || []).length === 1 && !/Gira|Nueva ruta/.test(sl.split('propio camino')[1]), sl.slice(-260));
  // mover el mapa: vuelve solo
  await page.mouse.move(200, 450); await page.mouse.down(); await page.mouse.move(120, 380, { steps: 5 }); await page.mouse.up(); await page.clock.runFor(300);
  const v1 = await page.locator('#bRecenter').isVisible(); await page.clock.runFor(9500);
  ok('mapa: se centra solo a los 8 s', v1 && !(await page.locator('#bRecenter').isVisible()), String(v1));
  await page.click('#bEnd'); await wait(4); await page.click('#sumOk'); await wait(2);

  // registro de toda la app
  await page.evaluate(() => { dispatchEvent(new ErrorEvent('error', { message: 'error de prueba' })); }); await wait(2);
  await setPg(page, 'logs'); await cap('registro-app');
  await page.click('#bAppLog'); await wait(3);
  const al = await page.evaluate(() => { const f = window.__log.files.filter(f => /^ciclolima-app-/.test(f.path))[0]; return f && JSON.parse(f.data); });
  const ty = new Set(al ? al.sucesos.map(e => e[1]) : []);
  ok('registro de la app: errores, rutas, fotos, toques, estacionamiento, batería, salida', ['error', 'rutas', 'fotos', 'toque', 'estacionamiento', 'bateria-viaje', 'salida'].every(t => ty.has(t)), [...ty].join());
  ok('registro de la app: estado y red', al && al.red['brouter.de'] && al.bateria.battLog.length >= 2 && al.mapa && al.voz && al.version, al && Object.keys(al).join());
  await closeSet(page);
  ok('mejoras: sin errores de JavaScript', errors.filter(e => !/error de prueba/.test(e)).length === 0, errors.join(' | '));
  await ctx.close();
};
