// Pruebas de gradas (21-dic): el 16-dic OSRM mandó el scooter por el puente peatonal de Javier Prado (gradas a los dos lados)
// sin avisar. Ahora cada ruta se revisa contra las escaleras de OSM (gradas.json) y las que marcas con la voz.
// Las llama test.js (todas, o solo estas: node pruebas/test.js gradasT)
const fs = require('fs');
module.exports = ({ mockNet, ok, HOME, END, PTS, REPO, GRA }) => async browser => {
  // la base real va en la app y tiene el puente de Javier Prado
  const real = JSON.parse(fs.readFileSync(REPO + '/gradas.json', 'utf8'));
  const jp = real.w.some(d => { let a = 0, o = 0; for (let i = 0; i < d.length; i += 2) { a += d[i]; o += d[i + 1]; if (Math.abs(a / 1e5 + 12.0925) < 0.0002 && Math.abs(o / 1e5 + 76.9808) < 0.0002) return true; } return false; });
  ok('gradas: la base de Lima va en la app y tiene el puente de Javier Prado', real.w.length > 6000 && jp && fs.existsSync(REPO + '/www/gradas.json'), real.w.length);

  // OSRM propone otro camino (norte y luego este) que sube una escalera; BRouter va sin gradas
  const line = (a, b, step) => { const n = Math.ceil(Math.hypot((b[0] - a[0]) * 110540, (b[1] - a[1]) * 108800) / step); const out = []; for (let i = 0; i <= n; i++) out.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); return out; };
  const CORNER = [END[0], HOME[1]], ALT = line(HOME, CORNER, 40).concat(line(CORNER, END, 40).slice(1));
  const enc = pts => { const out = []; let pa = 0, po = 0; for (const p of pts) { const a = Math.round(p[0] * 1e5), o = Math.round(p[1] * 1e5); out.push(a - pa, o - po); pa = a; po = o; } return out; };
  GRA.json = { base: '2026-12-21', w: [enc([ALT[3], ALT[4]]), enc([[HOME[0] - 0.003, HOME[1]], [HOME[0] - 0.0031, HOME[1]]])] };
  const dKm = ALT.length * 0.04;
  const osrmJson = { code: 'Ok', routes: [{ distance: dKm * 1000, duration: dKm * 240, geometry: { coordinates: ALT.map(p => [p[1], p[0]]) }, legs: [{ steps: [
    { maneuver: { type: 'depart', location: [HOME[1], HOME[0]] }, name: 'Calle Norte', mode: 'cycling', distance: 550 },
    { maneuver: { type: 'turn', modifier: 'right', location: [CORNER[1], CORNER[0]] }, name: 'Av. Este', mode: 'cycling', distance: 1700 },
    { maneuver: { type: 'arrive', location: [END[1], END[0]] }, name: '', mode: 'cycling', distance: 0 }] }] }] };

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.route(/capacitor\.js$/, r => r.fulfill({ contentType: 'application/javascript', body: '' }));
  await mockNet(page);
  let osrmN = 0;
  await page.route(/routing\.openstreetmap\.de/, r => { osrmN++; r.fulfill({ json: osrmJson, headers: { 'access-control-allow-origin': '*' } }); });
  await page.clock.install({ time: new Date('2026-12-21T09:00:00-05:00') });
  await page.addInitScript(() => {
    const log = window.__log = { spoken: [], watch: [] }; window.__ls = {}; window.__heard = [];
    const prefs = { vehicle: '"scooter"', scoId: '"grin"', voiceCfg: '{"id":"x","rate":1,"progress":true}' };
    const px = o => new Proxy(o, { get: (t, k) => k in t ? t[k] : k === 'then' ? undefined : async () => ({ files: [], keys: [], voices: [], remove() {} }) });
    const plugins = { Preferences: { keys: async () => ({ keys: Object.keys(prefs) }), get: async ({ key }) => ({ value: prefs[key] ?? null }), set: async ({ key, value }) => { prefs[key] = value; } },
      Share: px({}), Filesystem: px({}),
      Voz: px({ voices: async () => ({ voices: [{ id: 'x', name: 'Paulina', lang: 'es-MX', q: 'enhanced' }] }), speak: async o => { log.spoken.push(o.text); }, aiStatus: async () => ({ ok: false, why: '' }), addListener: async (n, cb) => { window.__ls[n] = cb; return { remove: async () => {} }; }, watchSend: async d => { log.watch.push(d); },
        listen: async () => ({ text: window.__heard.shift() || '' }) }),
      BackgroundGeolocation: { addWatcher: async (opt, cb) => { window.__geoCb = cb; return 'w1'; }, removeWatcher: async () => {} } };
    window.Capacitor = { isNativePlatform: () => true, registerPlugin: n => plugins[n] };
  });
  const send = (p, spd = 5) => page.evaluate(([la, lo, s]) => window.__geoCb({ latitude: la, longitude: lo, accuracy: 6, speed: s, bearing: null, time: Date.now() }), [p[0], p[1], spd]);
  const spoken = () => page.evaluate(() => window.__log.spoken.join(' | '));
  const wait = async (n = 6) => { for (let i = 0; i < n; i++) { await page.clock.runFor(200); await page.waitForTimeout(40); } };
  const talk = async t => { await page.evaluate(t => { window.__heard.push(t); const b = document.getElementById('bMic'); (b.offsetParent ? b : document.getElementById('bMicHome')).click(); }, t); await wait(); };
  const ls = k => page.evaluate(k => JSON.parse(localStorage.getItem(k)), k);
  const cards = () => page.evaluate(() => [...document.querySelectorAll('#routes .r')].map(e => e.innerText.replace(/\s+/g, ' ')));
  const goFin = async () => { await page.fill('#to', 'fin'); await page.locator('#to').press('Enter'); await wait(8); await page.click('#sug li >> nth=0'); await wait(14); };
  await page.goto('file:///' + REPO + '/www/index.html'); await page.clock.runFor(1500);
  await send(HOME, 0); await page.clock.runFor(500);

  // 1) la ruta de OSRM sube gradas → con scooter no se ofrece (antes salía como «Puede tener gradas»)
  await goFin();
  const c1 = await cards();
  ok('gradas: con scooter descarta la ruta de OSRM que sube una escalera', osrmN > 0 && c1.length >= 1 && c1.every(t => !/Tiene gradas|Puede tener gradas/.test(t)), osrmN + ' ' + c1.join(' // '));
  await page.screenshot({ path: __dirname + '/capturas/gradas-rutas.png' });

  // 2) «aquí hay gradas» (sin modo desarrollador): se guarda y la ruta lo avisa
  await page.click('#bX').catch(() => {}); await page.fill('#to', ''); await wait(2);
  await send(PTS[5], 0); await wait(2);
  await talk('Aquí hay gradas');
  const gm = await ls('gradasMio');
  ok('gradas: «aquí hay gradas» se anota sin modo desarrollador', /Anotado: aquí hay gradas/.test(await spoken()) && gm && Object.values(gm).some(v => v[0] === 1), JSON.stringify(gm));
  await send(HOME, 0); await wait(2);
  await goFin();
  const c2 = await cards();
  ok('gradas: si todas tienen gradas, la tarjeta lo dice', c2.length >= 1 && /Tiene gradas/.test(c2[0]), c2.join(' // '));

  // 3) en marcha avisa antes de llegar
  await page.click('#bGo'); await wait(1); await page.click('#bsSkip').catch(() => {}); await wait(3);
  for (let i = 0; i <= 3; i++) { await page.clock.runFor(8000); await send(PTS[i]); }
  await wait(3);
  ok('gradas: en marcha avisa que hay que cargar el scooter', /hay gradas\. Tendrás que cargar el scooter/.test(await spoken()), (await spoken()).slice(-220));

  // 4) «aquí no hay gradas» corrige
  await page.clock.runFor(8000); await send(PTS[5]); await wait(2);
  await talk('aquí no hay gradas');
  const gm2 = await ls('gradasMio');
  ok('gradas: «aquí no hay gradas» corrige lo marcado', /Anotado: aquí no hay gradas/.test(await spoken()) && Object.values(gm2).length === 1 && Object.values(gm2)[0][0] === 0, JSON.stringify(gm2));

  // 5) Apple Watch: recibe la navegación, vibra en los giros, sus botones corrigen el mapa y sus sensores detectan gradas
  const watch = () => page.evaluate(() => window.__log.watch);
  const rel = d => page.evaluate(d => window.__ls.reloj(d), d);
  let w = await watch();
  ok('reloj: recibe la navegación (giro, distancia, llegada, carril)', w.some(d => d.t === 'nav' && d.on && d.text && d.eta && d.lane), JSON.stringify(w.slice(-1)));
  await page.clock.runFor(8000); await send(PTS[20]); await wait(2);
  await rel({ t: 'marca', v: 'gradas' }); await wait(2);
  ok('reloj: «Hay gradas» se anota donde estás', Object.keys(await ls('gradasMio')).length === 2 && /Anotado: aquí hay gradas/.test(await spoken()), JSON.stringify(await ls('gradasMio')));
  await rel({ t: 'marca', v: 'st' }); await wait(2);
  ok('reloj: «Aquí NO hay ciclovía» corrige el mapa sin modo desarrollador', /Anotado: aquí no hay ciclovía/.test(await spoken()) && (await watch()).slice(-1)[0].lane === 'st', JSON.stringify((await watch()).slice(-1)));
  await rel({ t: 'marca', v: 'cy' }); await wait(2);
  for (let i = 21; i < 47; i++) { await page.clock.runFor(8000); await send(PTS[i]); }
  await wait(3);
  ok('reloj: vibra en los giros (izquierda)', (await watch()).some(d => d.t === 'giro' && d.dir === 'izq'), (await spoken()).slice(-300));
  await send(PTS[47], 0.4); await wait(2);
  for (let i = 0; i < 4; i++) { await rel({ t: 'sensores', vib: 0.3, pico: 1.2, giro: 2, alt: 1.1, pasos: 6, pisos: 0, act: 'camina', conf: 2, n: 125 }); await page.clock.runFor(5000); }
  w = await watch(); const pq = w.filter(d => d.t === 'pregunta').slice(-1)[0];
  ok('reloj: subir a pie sin avanzar → pregunta «¿Subiste gradas aquí?»', pq && /Subiste gradas/.test(pq.q), JSON.stringify(w.slice(-2)));
  await rel({ t: 'respuesta', id: pq && pq.id, si: true }); await wait(2);
  ok('reloj: «Sí» las guarda', Object.keys(await ls('gradasMio')).length === 3, JSON.stringify(await ls('gradasMio')));
  await page.click('#bEnd'); await wait(4);
  ok('reloj: al terminar se apaga', (await watch()).slice(-1)[0].on === false, JSON.stringify((await watch()).slice(-1)));
  ok('gradas: sin errores de JavaScript', errors.length === 0, errors.join(' | '));
  GRA.json = null;
  await ctx.close();
};
