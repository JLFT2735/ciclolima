// Arma la carpeta www/ que va dentro de la app del iPhone (la web de GitHub Pages sigue usando la raíz).
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

rmSync('www', { recursive: true, force: true });
mkdirSync('www');
for (const f of ['manifest.json', 'icon-192.png', 'icon-512.png', 'ciclovias-fotos.json', 'gradas.json']) copyFileSync(f, `www/${f}`);

// capacitor.js da window.Capacitor.registerPlugin sin necesitar un bundler
copyFileSync('node_modules/@capacitor/core/dist/capacitor.js', 'www/capacitor.js');
const html = readFileSync('index.html', 'utf8');
const tag = '<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"></script>';
if (!html.includes(tag)) throw new Error('No encontré la etiqueta de Leaflet en index.html');
writeFileSync('www/index.html', html.replace(tag, '<script src="capacitor.js"></script>\n' + tag));
console.log('www/ lista');
