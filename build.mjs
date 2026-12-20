// node build.mjs [đường dẫn index.html gốc]  -> www/index.html (dùng cho cả web và Android)
import { build } from 'esbuild';
import fs from 'fs';
const src = process.argv[2] || '/mnt/project-files/mi-muoi-app/index.html';
const r = await build({ entryPoints: ['src/shim.js'], bundle: true, minify: true, format: 'iife', target: ['es2020', 'chrome90'], write: false, legalComments: 'none' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
let html = fs.readFileSync(src, 'utf8');
if (!html.includes('<head>')) throw new Error('không thấy <head>');
html = html.replace('<meta name="viewport" content="width=device-width,initial-scale=1">', '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">')
  .replace('<head>', () => '<head>\n<meta name="theme-color" content="#7fd8b8"><link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png">\n<script>' + js + '</script>');
fs.mkdirSync('www', { recursive: true });
fs.writeFileSync('www/index.html', html);
for (const f of fs.readdirSync('public')) fs.copyFileSync('public/' + f, 'www/' + f);
console.log('www/index.html', (html.length / 1024).toFixed(0) + ' KB, shim', (js.length / 1024).toFixed(0) + ' KB');
