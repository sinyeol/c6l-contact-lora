// node shot.mjs  -> ../out/preview.png  (serves the case-pcb parent dir)
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'http'; import fs from 'fs'; import path from 'path'; import url from 'url';
const root = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(root) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
await new Promise(r => srv.listen(0, r));
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1400, height: 1170 }, deviceScaleFactor: 2 });
p.on('console', m => console.log('page:', m.text())); p.on('pageerror', e => console.log('err:', e.message));
await p.goto(`http://localhost:${srv.address().port}/case-pcb/preview/view.html`);
await p.waitForFunction('window.DONE', null, { timeout: 60000 });
await p.screenshot({ path: path.join(root, 'case-pcb/out/preview.png'), fullPage: true });
await b.close(); srv.close(); console.log('ok');
