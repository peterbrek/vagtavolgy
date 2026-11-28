import { build } from 'esbuild';
import fs from 'fs';
const PWA = process.argv.includes('--pwa');
const BUILD = Date.now().toString(36); // a kiadás azonosítója: ebből tudja az app, hogy van-e újabb
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', write: false, target: ['safari15'], legalComments: 'none' });
const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
let html = fs.readFileSync('template.html', 'utf8');
const head = PWA ? '<link rel="manifest" href="manifest.webmanifest">\n<link rel="apple-touch-icon" href="icon-180.png?v=2">\n<link rel="icon" href="icon-192.png?v=2">' : '';
const pre = PWA ? `window.__BUILD='${BUILD}';\n` : '';
const post = PWA ? "\nif('serviceWorker' in navigator&&location.protocol==='https:'){navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(function(r){document.addEventListener('visibilitychange',function(){if(!document.hidden)r.update().catch(function(){})})}).catch(function(){})}" : '';
html = html.replace('<!--PWA-->', head).replace('/*BUNDLE*/', () => pre + js + post);
const out = PWA ? 'dist/pwa/index.html' : 'dist/index.html';
fs.mkdirSync(out.replace(/\/[^/]+$/, ''), { recursive: true });
fs.writeFileSync(out, html);
if (PWA) fs.writeFileSync('dist/pwa/version.json', JSON.stringify({ v: BUILD }) + '\n');
console.log(out, (html.length / 1024).toFixed(0) + ' KB', PWA ? 'kiadás: ' + BUILD : '');
