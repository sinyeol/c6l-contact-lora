// node case/check2.mjs — 2조각 설계안(core2.js) 셀프체크: 기본값 오류 없음 + 조각마다 한 덩어리 + 슬라이더 양 끝에서 계산이 죽지 않음
import assert from 'node:assert/strict';
import { DEFS, defaults, model } from './core2.js';
import { initCsg, meshOf, stl } from './csg.js';

await initCsg();
const P = defaults(), m = model(P);
const errs = m.warn.filter(w => w[0] === 'error');
assert.equal(errs.length, 0, '기본값에 오류: ' + errs.join(' / '));
const [ox, oy, oz] = m.L.outer;
assert.deepEqual(Object.keys(m.bodies).sort(), ['Bottom', 'Top']);
assert.equal(m.L.mags.length, 6, '자석 6개');
assert.ok(m.L.stops.length >= 3, `스토퍼 ${m.L.stops.length}개`);
assert.ok(m.L.stops.every(p => p[0] > m.L.bat[0] && p[0] < m.L.bat[2] && p[1] > m.L.bat[1] && p[1] < m.L.bat[3]), '스토퍼는 배터리 위에만');
assert.ok(Math.abs(m.L.ZS + P.FLOOR - P.SEAM_H) < 1e-9, '아랫조각 높이 = SEAM_H');
for (const [name, node] of Object.entries(m.bodies)) {
  const me = meshOf(node);
  assert.ok(me.volume > 1000 && me.volume < ox * oy * oz / 2, `${name} 부피 이상 ${me.volume}`);
  assert.ok(stl(me).byteLength === 84 + me.idx.length / 3 * 50);
  assert.ok(me.genus >= 0, `${name} 가 여러 조각(genus ${me.genus})`);
  console.log(`${name}: ${(me.volume / 1000).toFixed(1)} cm³, 삼각형 ${me.idx.length / 3}, genus ${me.genus}`);
}
// 두 조각이 서로 파고들지 않는지(턱·자석 기둥·리브): 교집합 부피 ≈ 0
const ov = meshOf({ t: 'and', c: [m.bodies.Top, m.bodies.Bottom] }).volume;
assert.ok(ov < 0.5, `윗조각·아랫조각 겹침 ${ov.toFixed(2)} mm³`);
for (const d of DEFS) for (const v of d[8] ? d[8].map(o => o[0]) : [d[3], d[4]]) for (const node of Object.values(model({ ...P, [d[1]]: v }).bodies)) meshOf(node);
console.log(`바깥 ${m.L.outer.map(v => v.toFixed(1)).join('×')} mm, 스토퍼 ${m.L.stops.length}개, 경고 ${m.warn.length}건 — ok`);
