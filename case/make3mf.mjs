// node case/make3mf.mjs [값.json] [출력.3mf] — Bambu Studio(X1C) 프로젝트 3MF 를 만들고 스스로 검사
// 값.json = 앱의 크롬 localStorage `c6lcase.params.v2` (없으면 기본값). 앱의 "3MF · 뱀부랩 X1C" 버튼과 같은 결과.
// 검사: zip 을 다시 풀어 XML 을 읽고, 부품마다 메시 부피·크기가 manifold 결과와 같은지, 플레이트 안(베드 256)에 들어가고 서로 겹치지 않는지, 바닥 z=0 인지.
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { defaults, model } from './core.js';
import { initCsg, meshOf } from './csg.js';
import { bambu3mf, BED } from './bambu3mf.js';

await initCsg();
const [, , pf, out = 'c6l-case-x1c.3mf'] = process.argv;
const P = { ...defaults(), ...(pf ? JSON.parse(readFileSync(pf)) : {}) }, m = model(P);
const errs = m.warn.filter(w => w[0] === 'error').map(w => w[1]);
if (errs.length) console.log('⚠ 설정 오류(앱 빨간 줄):', errs.join(' / '));
const meshes = Object.fromEntries(Object.entries(m.bodies).map(([k, n]) => [k, meshOf(n)]));
const { bytes, plates } = bambu3mf(meshes);
writeFileSync(out, bytes);

// ---- 검사: zip 풀기(STORE/DEFLATE) ----
const dv = new DataView(bytes.buffer, bytes.byteOffset), files = {};
const eocd = bytes.length - 22; assert.equal(dv.getUint32(eocd, true), 0x06054b50, 'zip 끝 레코드 없음');
for (let i = 0, p = dv.getUint32(eocd + 16, true); i < dv.getUint16(eocd + 10, true); i++) {
  const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true), size = dv.getUint32(p + 20, true);
  const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nl)), d0 = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
  const raw = bytes.subarray(d0, d0 + size);
  files[name] = new TextDecoder().decode(dv.getUint16(p + 10, true) === 8 ? inflateRawSync(raw) : raw);
  p += 46 + nl + el + cl;
}
for (const f of ['[Content_Types].xml', '_rels/.rels', '3D/3dmodel.model', '3D/_rels/3dmodel.model.rels', 'Metadata/model_settings.config']) assert.ok(files[f], `${f} 없음`);
const attrs = s => Object.fromEntries([...s.matchAll(/([\w:]+)="([^"]*)"/g)].map(a => [a[1], a[2]]));
const items = [...files['3D/3dmodel.model'].matchAll(/<item ([^>]*)\/>/g)].map(a => attrs(a[1]));
const comps = Object.fromEntries([...files['3D/3dmodel.model'].matchAll(/<object id="(\d+)"[^>]*>\s*<components>\s*<component ([^>]*)\/>/g)].map(a => [a[1], attrs(a[2])]));
const cfg = files['Metadata/model_settings.config'];
const plateOf = Object.fromEntries([...cfg.matchAll(/<plate>([\s\S]*?)<\/plate>/g)].flatMap(a => {
  const id = +a[1].match(/plater_id" value="(\d+)/)[1];
  return [...a[1].matchAll(/object_id" value="(\d+)/g)].map(b => [b[1], id]);
}));
const names = Object.fromEntries([...cfg.matchAll(/<object id="(\d+)">\s*<metadata key="name" value="([^"]*)"/g)].map(a => [a[1], a[2]]));
const boxes = [];
for (const it of items) {
  const c = comps[it.objectid], f = files[c['p:path'].slice(1)];
  assert.ok(f, `${c['p:path']} 없음`);
  const V = [...f.matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"/g)].map(a => [+a[1], +a[2], +a[3]]);
  const T = [...f.matchAll(/<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"/g)].map(a => [+a[1], +a[2], +a[3]]);
  const [tx, ty, tz] = it.transform.split(' ').slice(9).map(Number);
  let vol = 0; for (const [a, b, d] of T) { const [p, q, r] = [V[a], V[b], V[d]]; vol += (p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6; }
  const lo = [0, 1, 2].map(k => Math.min(...V.map(v => v[k]))), hi = [0, 1, 2].map(k => Math.max(...V.map(v => v[k])));
  const pl = plateOf[it.objectid], key = plates.flat().find(o => o.name === names[it.objectid]).key, ref = meshes[key];
  assert.ok(pl, `${names[it.objectid]} 플레이트 없음`);
  assert.ok(Math.abs(vol - ref.volume) / ref.volume < 1e-4, `${names[it.objectid]} 부피 ${vol} ≠ ${ref.volume}`);
  assert.ok(Math.abs(lo[2] + tz) < 1e-6, `${names[it.objectid]} 바닥이 z=0 이 아님`);
  const x0 = tx + lo[0] - (pl - 1) * BED * 1.2, x1 = tx + hi[0] - (pl - 1) * BED * 1.2, y0 = ty + lo[1], y1 = ty + hi[1];
  assert.ok(x0 >= 0 && y0 >= 0 && x1 <= BED && y1 <= BED, `${names[it.objectid]} 가 플레이트 ${pl} 밖: ${[x0, y0, x1, y1].map(v => v.toFixed(1))}`);
  for (const b of boxes) if (b.pl === pl) assert.ok(x1 <= b.x0 || b.x1 <= x0 || y1 <= b.y0 || b.y1 <= y0, `${names[it.objectid]} 가 ${b.n} 와 겹침`);
  boxes.push({ pl, x0, x1, y0, y1, n: names[it.objectid] });
  console.log(`플레이트 ${pl}: ${names[it.objectid].padEnd(10)} ${(hi[0] - lo[0]).toFixed(1)}×${(hi[1] - lo[1]).toFixed(1)}×${(hi[2] - lo[2]).toFixed(1)} mm, 부피 ${(vol / 1000).toFixed(1)} cm³, 자리 X ${x0.toFixed(1)}~${x1.toFixed(1)} Y ${y0.toFixed(1)}~${y1.toFixed(1)}`);
}
assert.equal(items.length, Object.keys(meshes).length, '부품 수가 다름');
console.log(`${out} (${(bytes.length / 1024 / 1024).toFixed(1)} MB) — ok`);
