// Capturas de las pantallas principales (tamaño iPhone 16 Pro, claro y oscuro) para revisar el diseño.
// Uso: node scripts/build-www.mjs && node pruebas/ui.js   → pruebas/capturas/ui-*.png
const { chromium } = require('playwright');
const path = require('path');
const REPO = path.resolve(__dirname, '..').split(path.sep).join('/');
const OUT = path.join(__dirname, 'capturas'); require('fs').mkdirSync(OUT, { recursive: true });
const HOME = [-12.0900, -77.0860], TURN = [-12.0900, -77.0700], END = [-12.0850, -77.0700];
const line = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]);
const PTS = line(HOME, TURN, 40).concat(line(TURN, END, 14).slice(1));
const row = (p, d, way, node) => [String(Math.round(p[1] * 1e6)), String(Math.round(p[0] * 1e6)), '0', String(d), '1000', '0', '0', '0', '0', way, node, '0', '0'];
const brouter = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { 'filtered ascend': '3', messages: [
  ['Longitude', 'Latitude', 'Elevation', 'Distance', 'CostPerKm', 'ElevCost', 'TurnCost', 'NodeCost', 'InitialCost', 'WayTags', 'NodeTags', 'Time', 'Energy'],
  row(PTS[20], 870, 'highway=cycleway', 'highway=traffic_signals'), row(TURN, 870, 'highway=cycleway', ''), row(END, 555, 'highway=residential', '')] },
  geometry: { type: 'LineString', coordinates: PTS.map(p => [p[1], p[0], 100]) } }] };
(async () => {
  const b = await chromium.launch({ channel: 'msedge' });
  for (const scheme of ['light', 'dark']) {
    const ctx = await b.newContext({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 2, colorScheme: scheme });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.route(/capacitor\.js$/, r => r.fulfill({ contentType: 'application/javascript', body: '' }));
    await page.route(/overpass|open-meteo/, r => r.fulfill({ json: { elements: [], current: { temperature_2m: 22, precipitation: 0, wind_speed_10m: 8, wind_direction_10m: 180 } }, headers: { 'access-control-allow-origin': '*' } }));
    await page.route(/brouter\.de\/brouter\/profile/, r => r.fulfill({ json: { profileid: 'x' } }));
    await page.route(/brouter\.de\/brouter\?/, r => r.fulfill({ json: brouter, headers: { 'access-control-allow-origin': '*' } }));
    await page.route(/routing\.openstreetmap\.de|nominatim|photon|arcgis\.com/, r => r.fulfill({ json: { address: { road: 'Av. Prueba' }, features: [], candidates: [] } }));
    await page.addInitScript(() => {
      const prefs = { favs: JSON.stringify({ home: { name: 'Casa · Av. Costanera', lat: -12.09, lon: -77.086 }, work: { name: 'Huawei · Las Begonias 415', lat: -12.085, lon: -77.07 } }), vehicle: '"scooter"', scoId: '"grin"', trips: JSON.stringify([{ to: 'Parque Kennedy', time: 1260, dist: 6200, date: 1, veh: 'scooter', tLat: -12.1211, tLon: -77.0297 }, { to: 'Jockey Plaza', time: 1980, dist: 9800, date: 1, veh: 'scooter', tLat: -12.0858, tLon: -76.9772 }, { to: 'Plaza San Miguel', time: 540, dist: 2100, date: 1, veh: 'scooter', tLat: -12.0771, tLon: -77.0826 }]) };
      let cb = null;
      const plugins = {
        Preferences: { keys: async () => ({ keys: Object.keys(prefs) }), get: async ({ key }) => ({ value: prefs[key] ?? null }), set: async () => {} },
        BackgroundGeolocation: { addWatcher: async (o, c) => { cb = window.__geoCb = c; return 'w'; }, removeWatcher: async () => {} },
        Voz: { voices: async () => ({ voices: [] }), speak: async () => {}, stop: async () => {}, startHeading: async () => {}, stopHeading: async () => {}, addListener: async () => ({ remove: async () => {} }), liveStart: async () => {}, liveUpdate: async () => {}, liveEnd: async () => {} },
        Filesystem: { writeFile: async () => ({ uri: '' }), readdir: async () => ({ files: [] }), deleteFile: async () => {}, getUri: async () => ({ uri: '' }) },
        Share: { share: async () => {} },
      };
      window.Capacitor = { isNativePlatform: () => true, registerPlugin: n => plugins[n] };
    });
    await page.goto('file:///' + REPO + '/www/index.html');
    const send = (p, s = 5) => page.evaluate(([la, lo, s]) => window.__geoCb({ latitude: la, longitude: lo, accuracy: 6, speed: s, bearing: 90, time: Date.now() }), [p[0], p[1], s]);
    await page.waitForTimeout(1500); await send(HOME, 0); await page.waitForTimeout(3500);
    await page.screenshot({ path: path.join(OUT, `ui-${scheme}-1-inicio.png`) });
    await page.click('[data-fav="work"]').catch(() => page.click('[data-fav="ida"]'));
    await page.waitForSelector('#bGo', { timeout: 10000 }); await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(OUT, `ui-${scheme}-2-rutas.png`) });
    await page.click('#bGo'); await page.waitForTimeout(400);
    await page.waitForTimeout(600); await page.screenshot({ path: path.join(OUT, `ui-${scheme}-2b-bateria.png`) }); if (await page.locator('#battSheet').isVisible()) await page.evaluate(() => document.getElementById('bsSkip').click());
    for (let i = 0; i < 12; i++) { await send(PTS[i]); await page.waitForTimeout(250); }
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(OUT, `ui-${scheme}-3-navegando.png`) });
    await page.click('#bEnd'); await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(OUT, `ui-${scheme}-4-resumen.png`) });
    await page.click('#sumOk').catch(() => {}); await page.waitForTimeout(600);
    await page.click('#bSet'); await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, `ui-${scheme}-5-ajustes.png`) });
    await page.click('[data-go="voz"]'); await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, `ui-${scheme}-6-voz.png`) });
    await page.click('[data-page="voz"] .sback'); await page.waitForTimeout(600);
    await page.click('[data-go="veh"]'); await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, `ui-${scheme}-7-vehiculo.png`) });
    console.log(scheme, 'errores JS:', errs.length ? errs.join(' | ') : 0);
    await ctx.close();
  }
  await b.close();
})();
