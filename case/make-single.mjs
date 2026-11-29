// node case/make-single.mjs [index4.html] [출력.html] — 설계툴 페이지를 한 파일짜리 HTML 로 묶는다(공유용, 2026-11-25).
// 서버 없이 더블클릭(file://)으로 열리도록: style.css 를 넣고, JS 모듈은 base64 로 넣어 실행할 때 Blob URL 로 이어 붙이고,
// manifold.wasm 은 wasmBinary 로 넘긴다(locateFile 도 넘겨야 blob 주소 기준 new URL 이 실패하지 않는다). 다른 설계 페이지로 가는 링크는 뺀다(한 파일에는 없으니).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const page = process.argv[2] ?? 'index4.html', out = process.argv[3] ?? join(dir, page.replace(/\.html$/, '-single.html'));
const rd = f => readFileSync(join(dir, f));
let html = rd(page).toString();
const entry = html.match(/<script type="module" src="([^"]+)"><\/script>/)[1];

// 진입 모듈부터 상대 import 를 따라가며 모은다
const src = {}, todo = [entry];
while (todo.length) {
  const f = todo.pop();
  if (src[f]) continue;
  let code = rd(f).toString();
  if (f === 'csg.js') code = code.replace('await Module()', 'await Module(globalThis.__wasmOpts)');   // wasm 을 파일 대신 메모리에서
  src[f] = code;
  for (const [, , spec] of code.matchAll(/(?:from\s*|import\s*)(['"])(\.{1,2}\/[^'"]+)\1/g)) todo.push(posix.normalize(posix.join(posix.dirname(f), spec)));
}
if (!src['csg.js']?.includes('__wasmOpts')) throw new Error('csg.js 의 Module() 호출을 못 찾음 — wasm 을 넣을 수 없다');

const b64 = s => Buffer.from(s).toString('base64');
const loader = `<script type="module">
const SRC = ${JSON.stringify(Object.fromEntries(Object.entries(src).map(([f, c]) => [f, b64(c)])))};
const bytes = b => Uint8Array.from(atob(b), c => c.charCodeAt(0)), urls = {};
globalThis.__wasmOpts = { locateFile: p => p, wasmBinary: bytes(${JSON.stringify(b64(rd('vendor/manifold.wasm')))}) };
const load = f => urls[f] ??= URL.createObjectURL(new Blob([new TextDecoder().decode(bytes(SRC[f]))
  .replace(/(from\\s*|import\\s*)(['"])(\\.{1,2}\\/[^'"]+)\\2/g, (m, a, q, s) => a + q + load(new URL(s, 'http://x/' + f).pathname.slice(1)) + q)], { type: 'text/javascript' }));
await import(load(${JSON.stringify(entry)}));
</script>`;

html = html.replace(/<link rel="stylesheet" href="style\.css">/, () => `<style>\n${rd('style.css')}\n</style>`)
  .replace(/ · <a href="(index\d?|manual\d?)\.html"[^>]*>[^<]*<\/a>/g, '')
  .replace(/<script type="module" src="[^"]+"><\/script>/, () => loader);
writeFileSync(out, html);
console.log(`${out} — ${(html.length / 1024 / 1024).toFixed(2)} MB, 모듈 ${Object.keys(src).length}개: ${Object.keys(src).join(', ')}`);
