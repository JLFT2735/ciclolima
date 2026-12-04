// Capturas reales de la app (tamaño iPhone) en la Costanera, claro y oscuro, con teselas reales.
const { chromium } = require('playwright');
const path = require('path');
require('fs').mkdirSync(path.join(__dirname, 'capturas'), { recursive: true });
(async () => {
  const b = await chromium.launch({ channel: 'msedge' });
  for (const scheme of ['dark', 'light']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: scheme, geolocation: { latitude: -12.0885, longitude: -77.0868 }, permissions: ['geolocation'] });
    const p = await ctx.newPage();
    const bad = []; p.on('response', r => { if (r.status() >= 400 && /tile|openstreetmap/.test(r.url())) bad.push(r.status()); });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('file:///' + path.resolve(__dirname, '..').split(path.sep).join('/') + '/index.html');
    await p.waitForTimeout(7000);
    await p.screenshot({ path: path.join(__dirname, 'capturas', `app-${scheme}.png`) });
    console.log(scheme, 'teselas con error:', bad.length, 'errores JS:', errs.length ? errs.join(' | ') : 0);
    await ctx.close();
  }
  await b.close();
})();
