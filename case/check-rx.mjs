// 수신기 케이스 셀프체크: node case/check-rx.mjs
// ① 기본값이 case-rx/params.json 과 같다 ② 기본값 경고 0 ③ 부피·출력 크기가 build123d 결과(case-rx/out/summary.json)와 2% 안 ④ 부품마다 한 덩어리(떠 있는 탭·리브 없음) ⑤ 슬라이더 양 끝에서도 계산이 죽지 않는다
import { readFileSync } from 'node:fs';
import { DEFS, defaults, changedOnly, storedParams, model, printSize, BED, paramsJson, fromParamsJson } from './core-rx.js';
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
// 브라우저 저장값: 옛 기본값은 버리고, 사용자가 바꾼 값은 남는다
const st = { ...D, ...storedParams(null, { ...D, LAP_RB_X0: 124, LAP_RB_X1: 136, MON_S0: 32.5, CORNER_R: 5 }) };
if (JSON.stringify(changedOnly(st)) !== '{"CORNER_R":5}' || storedParams({ LAP_RB_X0: 124 }, D).LAP_RB_X0 !== 124) fail('브라우저 저장값 옮기기');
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
if (m.L.grille.front !== sum.grille_holes.front || m.L.grille.rear !== sum.grille_holes.rear || m.L.grille.fan !== sum.grille_holes.fan) fail('그릴 구멍 수');
for (const xs of m.L.grilleRows) if (!(Math.abs(xs[0] + xs.at(-1) - D.W_IN) < 1e-6)) fail('점 그릴 줄이 가운데가 아님');

// 단자 판은 3mm 이하 평판이어야 한다: 두꺼우면 단자 너트가 안 물리고, 벽이 있으면 너트를 못 돌린다(사용자, 2026-12-29)
const modT = printSize(meshOf(m.bodies.RearMod), m.printMap('RearMod'))[2];
if (modT > 3.01) fail(`단자 판 두께 ${modT.toFixed(1)}mm`);
// 단자 판은 선반을 떼면 위로 곧게 빠지고(옆 홈이 처음부터 끝까지 트임), 단자함 창 앞(플러그가 지나는 길)은 비어 있어야 한다
const pl = m.L.tb.plate, bx = (x0, y0, z0, x1, y1, z1) => ({ t: 'box', p: [x0, y0, z0, x1, y1, z1] }), ti0 = D.TB_X0 + pj.TB_WALL, hits = (n, b) => meshOf({ t: 'and', c: [m.bodies[n], b] }).volume;
if (hits('Bottom', bx(ti0 - pj.TB_SLOT + 0.2, pl[0], 3, ti0 + D.TB_W + pj.TB_SLOT - 0.2, pl[2], 60)) > 0.05) fail('단자 판을 위로 뺄 수 없음');
for (const n of Object.keys(m.bodies)) if (n !== 'Cap') { const v = hits(n, bx(ti0 + 0.01, pl[2] + 0.01, 6.01, ti0 + D.TB_W - 0.01, 200, pl[3] - 0.01)); if (v > 0.05) fail(`단자함 안(플러그 길)에 ${n} 이 ${v.toFixed(1)}mm³ 걸림`); }
// 마개: 뒷판 바깥면과 같은 면(튀어나옴 없음), 단자에서 곧게 나온 케이블이 지나고 아래로 빠질 수 있어야 한다(꽂은 채 끼우고 뺌)
const capBox = meshOf(m.bodies.Cap).pos.reduce((v, y, i) => i % 3 === 1 ? Math.max(v, y) : v, -Infinity), cw = D.CAP_HOLE / 2 - 0.1;
if (Math.abs(capBox - m.L.P3[0]) > 0.01) fail(`마개가 뒷판 면에서 ${(capBox - m.L.P3[0]).toFixed(2)}mm 어긋남`);
for (const [n, x, z] of m.L.holesR) if (hits('Cap', bx(x - cw, 90, 0, x + cw, 200, z)) > 0.05) fail(`${n} 케이블이 마개에 걸림`);

// 가림판 끼움: 제자리에서 어느 부품과도 안 겹치고, 오른쪽 프레임을 뗀 채 X 로 밀어 넣는 길(판 단면을 X 0.5 ~ 오른쪽 밖까지)이 앞판 홈·탭·보드·모니터에 안 걸려야 한다
const sweep = { t: 'prism', pts: m.L.shield, x0: 0.5, x1: 300 };
for (const [n, b] of [...Object.entries(m.bodies), ...Object.entries(m.refs)]) {
  if (n === 'Shield') continue;
  const v0 = meshOf({ t: 'and', c: [b, m.bodies.Shield] }).volume, v1 = n === 'FrameR' ? 0 : meshOf({ t: 'and', c: [b, sweep] }).volume;
  if (v0 > 0.05) fail(`가림판이 제자리에서 ${n} 과 ${v0.toFixed(1)}mm³ 겹침`);
  if (v1 > 0.05) fail(`가림판을 옆에서 밀어 넣는 길이 ${n} 에 ${v1.toFixed(1)}mm³ 걸림`);
}

// 판 모서리: 바깥면을 베드에 대고 뽑을 때(첫 층 0.2, 다음부터 0.16) 층마다 허공으로 나가는 양이 선 폭 0.42 의 70% 이하여야 한다 — 넘으면 처진다(R6 그대로면 0.75mm)
// 모서리는 프레임 홈 속 끝까지 같은 단면이어야 한다 — 끝만 다르면 옆판 틈으로 단이 보인다(사용자, 2026-12-29)
for (const part of ['Front', 'Bottom', 'Top', 'Rear']) {
  const mesh = meshOf(m.bodies[part]), map = m.printMap(part), all = Array.from({ length: mesh.pos.length / 3 }, (_, i) => map(mesh.pos[i * 3], mesh.pos[i * 3 + 1], mesh.pos[i * 3 + 2]));
  const z0 = all.reduce((v, q) => Math.min(v, q[2]), Infinity);
  const ext = (z, end = false) => {   // 높이 z 단면의 Y 최소·최대, end: 왼쪽 끝면만
    let lo = Infinity, hi = -Infinity;
    for (let t = 0; t < mesh.idx.length; t++) {
      const a = all[mesh.idx[t]], b = all[mesh.idx[t % 3 === 2 ? t - 2 : t + 1]], f = (z0 + z - a[2]) / (b[2] - a[2]);
      if (!(f >= 0 && f <= 1)) continue;
      const x = a[0] + f * (b[0] - a[0]), y = a[1] + f * (b[1] - a[1]);
      if (!end || x < -D.GROOVE + 1e-3) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
    }
    return [lo, hi];
  };
  let step = 0, jog = 0;
  for (let z = 0.28, p = ext(0.1); z < D.T; z += 0.16) { const q = ext(z), e = ext(z, true); step = Math.max(step, p[0] - q[0], q[1] - p[1]); jog = Math.max(jog, Math.abs(e[0] - q[0]), Math.abs(q[1] - e[1])); p = q; }
  console.log(`${part} 모서리 층간 돌출 최대 ${step.toFixed(2)}mm`);
  if (!(step <= 0.42 * 0.7)) fail(`${part} 모서리가 한 층에 ${step.toFixed(2)}mm 허공으로 나감 — 처짐`);
  if (!(jog < 0.01)) fail(`${part} 모서리가 옆 끝에서 ${jog.toFixed(2)}mm 다름 — 옆판 틈으로 단이 보임`);
}

// 조립 간섭: 부품·참고 형상 모든 짝
const solids = Object.entries({ ...m.bodies, ...m.refs });
solids.forEach(([na, a], i) => solids.slice(i + 1).forEach(([nb, b]) => { const v = meshOf({ t: 'and', c: [a, b] }).volume; if (v > 0.05) fail(`${na} 와 ${nb} 가 ${v.toFixed(1)}mm³ 겹침`); }));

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
