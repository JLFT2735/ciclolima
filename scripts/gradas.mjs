// Genera gradas.json: todas las escaleras (highway=steps) de Lima según OpenStreetMap.
// La app las usa para que el scooter no pase por gradas aunque el servidor de rutas no avise (OSRM no avisa:
// el 16-dic mandó por el puente peatonal de Javier Prado con gradas a los dos lados).
// Uso: node scripts/gradas.mjs            (descarga de Overpass)
//      node scripts/gradas.mjs steps.json (usa una descarga ya hecha)
import { readFileSync, writeFileSync } from 'node:fs';

const BB = '-12.32,-77.22,-11.70,-76.75';
const Q = `[out:json][timeout:170];way["highway"="steps"](${BB});out geom qt;`;
const SERVERS = ['https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass-api.de/api/interpreter'];

let j = null;
if (process.argv[2]) j = JSON.parse(readFileSync(process.argv[2], 'utf8'));
else for (const u of SERVERS) {
  try {
    const r = await fetch(u, { method: 'POST', body: 'data=' + encodeURIComponent(Q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    const t = await r.text(); if (!t.trim().startsWith('{')) { console.log(u, r.status); continue; }
    j = JSON.parse(t); break;
  } catch (e) { console.log(u, e.message); }
}
if (!j) throw new Error('Ningún servidor de Overpass respondió');

// cada escalera: [lat0, lon0, dlat1, dlon1, ...] en enteros de 1e-5 grados (~1 m), con diferencias para que pese poco
const w = j.elements.filter(e => e.type === 'way' && e.geometry && e.geometry.length > 1).map(e => {
  const out = []; let pa = 0, po = 0;
  e.geometry.forEach((p, i) => {
    const a = Math.round(p.lat * 1e5), o = Math.round(p.lon * 1e5);
    if (i && a === pa && o === po) return;
    out.push(a - pa, o - po); pa = a; po = o;
  });
  return out;
}).filter(x => x.length >= 4);
const base = (j.osm3s && j.osm3s.timestamp_osm_base || '').slice(0, 10);
writeFileSync('gradas.json', JSON.stringify({ base, w }));
console.log('gradas.json:', w.length, 'escaleras, OSM del', base);
