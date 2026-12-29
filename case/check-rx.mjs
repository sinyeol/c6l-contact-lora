// 수신기 케이스 셀프체크: node case/check-rx.mjs
// ① 기본값이 case-rx/params.json 과 같다 ② 기본값 경고 0 ③ 부피·출력 크기가 build123d 결과(case-rx/out/summary.json)와 2% 안 ④ 부품마다 한 덩어리(떠 있는 탭·리브 없음) ⑤ 슬라이더 양 끝에서도 계산이 죽지 않는다
import { readFileSync } from 'node:fs';
import { DEFS, defaults, model, printSize, BED, paramsJson, fromParamsJson } from './core-rx.js';
import { initCsg, meshOf } from './csg.js';
const wasm = await initCsg();
const pieces = mesh => { const mm = new wasm.Manifold(new wasm.Mesh({ numProp: 3, vertProperties: mesh.pos, triVerts: mesh.idx })), ps = mm.decompose(), n = ps.length; ps.forEach(p => p.delete()); mm.delete(); return n; };

const here = new URL('.', import.meta.url), rd = p => JSON.parse(readFileSync(new URL(p, here)));
const pj = rd('../case-rx/params.json'), sum = rd('../case-rx/out/summary.json'), D = defaults();
const split = { FRONT_GRILLE_S0: ['FRONT_GRILLE_S', 0], FRONT_GRILLE_S1: ['FRONT_GRILLE_S', 1], REAR_GRILLE_Z0: ['REAR_GRILLE_Z', 0], REAR_GRILLE_Z1: ['REAR_GRILLE_Z', 1], USBC_HOLE_W: ['USBC_HOLE', 0], USBC_HOLE_H: ['USBC_HOLE', 1] };
let bad = 0;
const fail = m => { console.log('FAIL', m); bad++; };
for (const k in D) { const v = split[k] ? pj[split[k][0]][split[k][1]] : pj[k]; if (v !== D[k]) fail(`기본값 ${k}=${D[k]} ≠ params.json ${v}`); }
for (const d of DEFS) if (d[7] < d[3] || d[7] > d[4]) fail(`${d[1]} 기본값이 범위 밖`);
const pj2 = paramsJson(D), keys = new Set([...Object.keys(pj), ...Object.keys(pj2)].filter(k => !k.startsWith('_')));
for (const k of keys) if (JSON.stringify(pj[k]) !== JSON.stringify(pj2[k])) fail(`params.json 내보내기 ${k}: ${JSON.stringify(pj2[k])} ≠ ${JSON.stringify(pj[k])}`);
const back = fromParamsJson(pj); for (const k in D) if (back[k] !== D[k]) fail(`params.json 불러오기 ${k}`);

const m = model(D);
if (m.warn.length) fail('기본값 경고: ' + m.warn.map(w => w[1]).join(' / '));
for (const [n, node] of Object.entries(m.bodies)) {
  const mesh = meshOf(node), v = mesh.volume / 1000, ref = sum.volume_cm3[n], sz = printSize(mesh, m.printMap(n)).map(x => +x.toFixed(1));
  const dv = Math.abs(v - ref) / ref, dsz = sz.map((x, i) => Math.abs(x - sum.print_size_mm[n][i]));
  console.log(n.padEnd(7), `${v.toFixed(1)} cm³ (build123d ${ref}, ${(dv * 100).toFixed(2)}%)`, `출력 ${sz.join('×')} (build123d ${sum.print_size_mm[n].join('×')})`, `genus ${mesh.genus}`);
  if (dv > 0.02) fail(`${n} 부피 차이 ${(dv * 100).toFixed(1)}%`);
  if (Math.max(...dsz) > 1.5) fail(`${n} 출력 크기 차이`);
  if (Math.max(sz[0], sz[1]) > BED - 4 || sz[2] > BED - 4) fail(`${n} 베드보다 큼`);
  if (pieces(mesh) !== 1) fail(`${n} 이 ${pieces(mesh)}조각 — 떠 있는 탭·리브`);
}
for (const [n, node] of Object.entries(m.refs)) if (!(meshOf(node).volume > 0)) fail(`${n} 빈 참고 형상`);
const near = (a, b) => Math.abs(a - b) < 0.15;
if (!m.L.outer.every((v, i) => near(v, [sum.outer_mm.W, sum.outer_mm.D, sum.outer_mm.H][i]))) fail(`외곽 ${m.L.outer} ≠ ${JSON.stringify(sum.outer_mm)}`);
if (!near(m.L.screenZ, sum.screen_center_height)) fail('화면 중심 높이');
if (m.L.grille.front !== sum.grille_holes.front || m.L.grille.rear !== sum.grille_holes.rear) fail('그릴 구멍 수');

// 가림판 끼움: 제자리에서 어느 부품과도 안 겹치고, 오른쪽 프레임을 뗀 채 X 로 밀어 넣는 길(판 단면을 X 0.5 ~ 오른쪽 밖까지)이 앞판 홈·탭·보드·모니터에 안 걸려야 한다
const sweep = { t: 'prism', pts: m.L.shield, x0: 0.5, x1: 300 };
for (const [n, b] of [...Object.entries(m.bodies), ...Object.entries(m.refs)]) {
  if (n === 'Shield') continue;
  const v0 = meshOf({ t: 'and', c: [b, m.bodies.Shield] }).volume, v1 = n === 'FrameR' ? 0 : meshOf({ t: 'and', c: [b, sweep] }).volume;
  if (v0 > 0.05) fail(`가림판이 제자리에서 ${n} 과 ${v0.toFixed(1)}mm³ 겹침`);
  if (v1 > 0.05) fail(`가림판을 옆에서 밀어 넣는 길이 ${n} 에 ${v1.toFixed(1)}mm³ 걸림`);
}

// 앞판 앞 모서리: 앞면을 베드에 댄 자세에서 바깥 모서리(베드 ~ R 높이, 보이는 구간)에 45° 보다 누운 아래 향 면이 없고, 튀어나온 만큼 프레임에 안 걸려야 한다
{
  const mesh = meshOf(m.bodies.Front), map = m.printMap('Front'), p = i => map(mesh.pos[i * 3], mesh.pos[i * 3 + 1], mesh.pos[i * 3 + 2]);
  const all = Array.from({ length: mesh.pos.length / 3 }, (_, i) => p(i)), lim = j => [Math.min(...all.map(q => q[j])), Math.max(...all.map(q => q[j]))];
  const [y0, y1] = lim(1), z0 = lim(2)[0];
  let area = 0;
  for (let t = 0; t < mesh.idx.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(j => all[mesh.idx[t + j]]), u = b.map((v, j) => v - a[j]), w = c.map((v, j) => v - a[j]);
    const nn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...nn), g = j => (a[j] + b[j] + c[j]) / 3;
    if (l > 1e-9 && nn[2] / l < -Math.SQRT1_2 - 1e-3 && g(2) > z0 + 0.01 && g(2) < z0 + D.CORNER_R && Math.min(g(1) - y0, y1 - g(1)) < D.CORNER_R && g(0) > D.GROOVE_FIT && g(0) < D.W_IN - D.GROOVE_FIT) area += l / 2;
  }
  if (area > 0.05) fail(`앞판 앞 모서리에 45° 보다 누운 면 ${area.toFixed(1)}mm² — 처지고 서포트가 붙음`);
  for (const n of ['FrameL', 'FrameR']) { const v = meshOf({ t: 'and', c: [m.bodies.Front, m.bodies[n]] }).volume; if (v > 0.05) fail(`앞판이 ${n} 과 ${v.toFixed(1)}mm³ 겹침`); }
}

// 슬라이더 양 끝: 하나씩 최소·최대로 — 형상 계산이 예외 없이 끝나야 한다(경고는 나와도 됨)
let n = 0;
for (const d of DEFS) for (const v of [d[3], d[4]]) {
  const mm = model({ ...D, [d[1]]: v });
  if (mm.warn.some(w => w[0] === 'error')) continue;   // 옆모습이 깨지는 값은 앱이 오류로 막는다
  try { for (const node of Object.values(mm.bodies)) meshOf(node); n++; } catch (e) { fail(`${d[1]}=${v}: ${e.message}`); }
}
console.log(`슬라이더 양 끝 ${n}개 조합 계산`);
console.log(bad ? `실패 ${bad}` : 'OK');
process.exit(bad ? 1 : 0);
