// Prueba con servicios reales (sin simular nada): planea Casa → Trabajo y muestra las rutas.
// Sirve para ver si las ciclovías de OpenStreetMap en vivo cambian el % de ciclovía. Uso: node pruebas/real.js
const { chromium } = require('playwright');
const path = require('path');
const REPO = path.resolve(__dirname, '..').split(path.sep).join('/');
(async () => {
  const browser = await chromium.launch({ channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, geolocation: { latitude: -12.0900, longitude: -77.0860 }, permissions: ['geolocation'] });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  let ovp = 0; const ovpSt = {};
  page.on('response', r => { if (/interpreter/.test(r.url())) { ovp++; const k = new URL(r.url()).host + ' ' + r.status(); ovpSt[k] = (ovpSt[k] || 0) + 1; } });
  page.on('requestfailed', r => { if (/interpreter/.test(r.url())) { const k = new URL(r.url()).host + ' FALLÓ ' + (r.failure() || {}).errorText; ovpSt[k] = (ovpSt[k] || 0) + 1; } });
  process.on('exit', () => console.log('Overpass:', JSON.stringify(ovpSt)));
  await page.goto('file:///' + REPO + '/index.html');
  await page.waitForTimeout(2500);
  const t0 = Date.now();
  await page.click('[data-fav="ida"]');
  await page.waitForSelector('#bGo', { timeout: 60000 });
  console.log(`Rutas en ${((Date.now() - t0) / 1000).toFixed(1)} s · cuadros de OSM descargados: ${ovp}`);
  console.log((await page.locator('#routes > p').allInnerTexts()).join('\n'));
  for (const c of await page.locator('#routes .r').allInnerTexts()) console.log('· ' + c.replace(/\s+/g, ' ').slice(0, 170));
  // si las ciclovías de OSM llegan tarde, la app revisa las rutas en pantalla: esperar hasta 90 s
  const late = await page.waitForFunction(() => /Ciclovías revisadas/.test(document.getElementById('routes').textContent), null, { timeout: 90000 }).then(() => true).catch(() => false);
  console.log(late ? 'Revisión tardía con OSM:' : 'OSM no respondió en 90 s');
  if (late) { console.log((await page.locator('#routes > p').allInnerTexts()).join('\n')); for (const c of await page.locator('#routes .r').allInnerTexts()) console.log('· ' + c.replace(/\s+/g, ' ').slice(0, 120)); }
  // segunda vez: ya con las ciclovías guardadas
  await page.click('[data-fav="vuelta"]'); await page.waitForTimeout(500);
  await page.click('[data-fav="ida"]'); await page.waitForTimeout(500); await page.waitForSelector('#bGo', { timeout: 60000 });
  console.log('Segunda vez:'); for (const c of await page.locator('#routes .r').allInnerTexts()) console.log('· ' + c.replace(/\s+/g, ' ').slice(0, 120));
  console.log('Ajustes →', (await page.locator('#cycBox').innerText()).replace(/\s+/g, ' ').slice(0, 500));
  console.log(errors.length ? 'ERRORES: ' + errors.join(' | ') : 'Sin errores de JavaScript');
  await browser.close();
})();
