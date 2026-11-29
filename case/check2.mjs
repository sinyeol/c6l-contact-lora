// node case/check2.mjs — 2조각 설계안(core2.js) 셀프체크: 기본값 오류 없음 + 조각마다 한 덩어리 + 슬라이더 양 끝에서 계산이 죽지 않음
import assert from 'node:assert/strict';
import { DEFS, defaults, model, layout } from './core2.js';
import { initCsg, meshOf, stl } from './csg.js';
const add = (...c) => ({ t: 'add', c });
const errs2 = h => h.warn.filter(w => w[0] === 'error');

await initCsg();
const P = defaults(), m = model(P);
const errs = m.warn.filter(w => w[0] === 'error');
assert.equal(errs.length, 0, '기본값에 오류: ' + errs.join(' / '));
const [ox, oy, oz] = m.L.outer;
assert.deepEqual(Object.keys(m.bodies).sort(), ['Bottom', 'Mount', 'Top']);
assert.equal(m.L.mags.length, 4, '자석 4개(기본)');
assert.equal(layout({ ...P, MAG_SIDE: 2 }).mags.length, 6, '옆 자석 켜면 6개');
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
// 직접 배치: 스토퍼를 C6L 위에 두면 오류, 자동으로 바꾸면 격자 배치. 옆 자석은 가까운 벽에 붙는다
assert.ok(model({ ...P, S1_X: m.L.c6l[0] + 20, S1_Y: (m.L.c6l[1] + m.L.c6l[3]) / 2 }).warn.some(w => w[0] === 'error' && w[1].startsWith('스토퍼 1')), '스토퍼-C6L 겹침 검사');
assert.ok(model({ ...P, STOP_MODE: 0, USB_MODE: 2 }).L.stops.length >= 3, '자동 스토퍼');   // 기본 단자·스위치 자리면 격자 칸이 2개만 남는다
{ const s = layout({ ...P, MAG_SIDE: 2, MAG1_X: 70, MAG1_Y: 2 }).side[0], cr = P.COL_D / 2; assert.deepEqual(s, [70, cr], `앞벽에 붙어야 함 ${s}`);
  const meY = meshOf(model({ ...P, MAG_SIDE: 2, MAG1_X: 70, MAG1_Y: 2 }).bodies.Bottom); assert.ok(meY.genus >= 0); }
// 세운 USB-C 단자·전원 스위치(기본 켬): C6L 위로 옮기면 오류, 벽 쪽을 보게 하면 플러그 자리 경고, 단자를 끄면 둘 다 없음
assert.ok(m.L.usbw && m.L.sld && m.refs.REF_usbc && m.refs.REF_switch, '단자·스위치 기본 켬');
assert.ok(model({ ...P, USBW_CX: 40, USBW_CY: 26 }).warn.some(w => w[0] === 'error' && w[1].startsWith('USB-C 단자 받침벽')), '단자-C6L 겹침 검사');
assert.ok(model({ ...P, USBW_CY: m.L.IY - 8 }).warn.some(w => w[0] === 'warn' && w[1].includes('벽에 막힘')), '플러그 자리-벽 검사');
assert.ok(model({ ...P, SLD_X: 30, SLD_Y: 26 }).warn.some(w => w[0] === 'error' && w[1].startsWith('전원 스위치가')), '스위치-C6L 겹침 검사');
assert.ok(!layout({ ...P, USB_MODE: 2, SLD_L: 0 }).usbw && !layout({ ...P, SLD_L: 0 }).sld, '단자·스위치 끄기');
for (const dir of [0, 1, 3]) assert.ok(meshOf(model({ ...P, USBW_DIR: dir, USBW_CX: 112, USBW_CY: 34.6 }).bodies.Top).genus >= 0);
// USB-C 분리 받침: 별도 부품(Mount), 윗조각과 안 겹침, 귀 볼트 구멍이 뚜껑 기둥 인서트 구멍과 같은 자리
{ const me = meshOf(m.bodies.Mount); assert.ok(me.genus >= 0 && me.volume > 1000 && me.volume < 6000, `받침 ${me.volume} genus ${me.genus}`);
  assert.ok(meshOf({ t: 'and', c: [m.bodies.Top, m.bodies.Mount] }).volume < 0.5, '받침-윗조각 겹침');
  assert.ok(meshOf({ t: 'and', c: [m.bodies.Mount, m.refs.REF_usbc] }).volume < 0.5, '받침-커넥터 겹침');
  assert.equal(m.L.usbw.screws.length, 4, '받침 볼트 4개');
  { const u = layout({ ...P, USBM_PITCH: 15 }).usbw; assert.ok(Math.abs(Math.hypot(u.screws[0][0] - u.screws[1][0], u.screws[0][1] - u.screws[1][1]) - 15) < 1e-9, '앞뒤 볼트 간격 조절');
    assert.ok(model({ ...P, USBM_PITCH: 5 }).warn.some(w => w[1].includes('기둥이 붙는다')), '간격 좁음 경고'); }
  assert.ok(!model({ ...P, USB_MODE: 2 }).bodies.Mount, '단자 없으면 받침 없음'); }
// 두 조각이 서로 파고들지 않는지(턱·자석 기둥·리브): 교집합 부피 ≈ 0
const ov = meshOf({ t: 'and', c: [m.bodies.Top, m.bodies.Bottom] }).volume;
assert.ok(ov < 0.5, `윗조각·아랫조각 겹침 ${ov.toFixed(2)} mm³`);
// 18650 설계(P.PWR = 1, index3.html): 보조배터리·USB-C 단자 없음, 홀더 둘레 턱 6토막, 셀 축 스토퍼 2개. 홀더를 C6L·PCB 밑으로 옮기면 쌓여 안쪽이 높아진다
{ const Q = { ...P, PWR: 1 }, h = model(Q), e18 = h.warn.filter(w => w[0] === 'error');
  assert.equal(e18.length, 0, '18650 기본값에 오류: ' + e18.join(' / '));
  assert.deepEqual(Object.keys(h.bodies).sort(), ['Bottom', 'Top']);
  assert.ok(!h.L.usbw && h.L.rails.length === 6 && h.L.stops.length === 0, '18650 배치(홀더가 옆이라 스토퍼 자동 없음)');
  assert.equal(layout({ ...Q, STOP_USE: 1 }).stops.length, 2, '스토퍼 항상 → 셀 축 2곳');
  assert.ok(layout({ ...Q, STOP_USE: 1 }).stops.every(p => p[0] > h.L.bat[0] && p[0] < h.L.bat[2] && p[1] > h.L.bat[1] && p[1] < h.L.bat[3]), '스토퍼는 셀 위');
  for (const [n, node] of Object.entries(h.bodies)) { const me = meshOf(node); assert.ok(me.genus >= 0 && me.volume > 1000, `18650 ${n} genus ${me.genus}`); console.log(`18650 ${n}: ${(me.volume / 1000).toFixed(1)} cm³`); }
  assert.ok(meshOf({ t: 'and', c: [h.bodies.Top, h.bodies.Bottom] }).volume < 0.5, '18650 윗조각·아랫조각 겹침');
  assert.ok(meshOf({ t: 'and', c: [h.bodies.Bottom, h.refs.REF_battery] }).volume < 0.5, '홀더가 둘레 턱·바닥에 파고듦');
  assert.ok(meshOf({ t: 'and', c: [h.bodies.Top, h.refs.REF_battery] }).volume < 0.5, '홀더가 윗조각(스토퍼)에 파고듦');
  const st = layout({ ...Q, HOLD_X: 80 });
  assert.ok(st.under && st.IH > h.L.IH + 10, `C6L·PCB 밑이면 쌓음 ${st.IH}`);
  assert.ok(model({ ...Q, HOLD_X: 10 }).warn.some(w => w[0] === 'error' && w[1].includes('안쪽을 벗어남')), '홀더 벗어남 검사');
  assert.ok(meshOf(model({ ...Q, HOLD_ROT: 0, HOLD_X: 95, HOLD_Y: 60, BOX_L: 180 }).bodies.Bottom).genus >= 0, '가로 홀더');
  for (const d of DEFS.filter(d => d[0] === '18650 홀더')) for (const v of d[8] ? d[8].map(o => o[0]) : [d[3], d[4]]) for (const node of Object.values(model({ ...Q, [d[1]]: v }).bodies)) meshOf(node); }
// 리튬폴리머 설계(P.PWR = 2, index4.html): 팩 + 직접 만드는 택트 PCB, 길고 좁게(버튼 캡 Keys 는 캡마다 따로라 genus 검사 안 함). 오류 없음·조각 안 겹침·팩이 턱에 안 파고듦·택트 PCB 치수 검사
{ const Q = defaults(2), h = model(Q), eL = h.warn.filter(w => w[0] === 'error');
  assert.ok(!h.warn.some(w => w[1].includes('플러그 자리')) && model({ ...defaults(0), C6L_Y: 60 }).warn.some(w => w[1].includes('플러그 자리')), 'C6L 플러그 자리 검사는 보조배터리 설계만');
  assert.equal(eL.length, 0, '리튬폴리머 기본값에 오류: ' + eL.join(' / '));
  // 반반 이음선(SEAM_MODE 1): 윗조각 = 아랫조각 높이, 안테나 구멍이 이음선에 걸리면 두 조각에 나눠 파서 C6L SMA 가 아랫조각에 안 닿음
  { const r = layout({ ...Q, SEAM_MODE: 1 }); assert.ok(Math.abs((r.ZS + Q.FLOOR) - (r.IH + Q.LID_T - r.ZS)) < 1e-9 && r.smaSplit, `반반 ${r.ZS + Q.FLOOR} / ${r.IH + Q.LID_T - r.ZS}`); }
  assert.ok(Math.abs(h.L.ZS - h.L.smaZ) < 1e-9 && !h.warn.some(w => w[1].includes('% 휨')), '기본: 이음선 = SMA 중심, 걸쇠 휨 2.5% 이하');
  assert.ok(h.L.smaSplit && meshOf({ t: 'and', c: [h.bodies.Bottom, h.refs.REF_C6L] }).volume < 0.5, '안테나 구멍 나눔 — SMA 가 아랫조각에 안 닿음');
  assert.ok(Math.abs(h.L.IH - Math.max(h.L.elec + 3, Q.HOLD_H + 1)) < 1e-9, '케이스 높이는 부품으로만(안테나 구멍이 높이를 올리지 않음)');
  const [lx, ly] = h.L.outer; assert.ok(lx > 2 * ly && ly < 60, `길고 좁게 ${lx}×${ly}`);
  assert.ok(h.L.keys.length === 2 && h.L.stand.length === 2 && h.L.stops.length === 0, '버튼 2·기둥 2·스토퍼 없음(팩이 옆)');
  { const m3 = layout({ ...Q, TP_L: 35, TP_W: 15.2, TP_N: 3, TP_P: 7.3, TP_HI: 3.3 }); assert.ok(m3.keysAll.length === 3 && m3.keys.length === 2 && m3.keys[1] === m3.keysAll[2], '3버튼 모듈: 버튼 1·3 만'); }
  assert.equal(layout({ ...Q, TP_N: 3, TP_P: 7.3, MID_KEY: 1 }).keys.length, 3, '가운데 버튼 켜기');
  assert.ok(layout({ ...Q, HOLD_X: 80 }).stops.length > 0 && !layout({ ...Q, HOLD_X: 80, STOP_USE: 2 }).stops.length, '스토퍼 자동: 쌓이면 생김 / 없음 선택');
  for (const [n, node] of Object.entries(h.bodies)) { const me = meshOf(node); assert.ok((n === 'Keys' || me.genus >= 0) && me.volume > 50, `리튬폴리머 ${n} genus ${me.genus}`); console.log(`리튬폴리머 ${n}: ${(me.volume / 1000).toFixed(1)} cm³`); }
  assert.ok(meshOf({ t: 'and', c: [h.bodies.Top, h.bodies.Bottom] }).volume < 0.5, '리튬폴리머 윗조각·아랫조각 겹침');
  for (const r of ['REF_battery', 'REF_buttonPCB']) assert.ok(meshOf({ t: 'and', c: [add(h.bodies.Top, h.bodies.Bottom), h.refs[r]] }).volume < 0.5, `${r} 가 케이스에 파고듦`);
  { const t = layout({ ...Q, HOLD_X: 88.9 });   // 둘레 턱만 Grove 자리에 걸치면 쌓지 않는다(2026-11-25 사용자 단면 — 팩 위가 9mm 비었음)
    assert.ok(!t.under && t.IH < h.L.IH + 1 && t.ZB >= Q.HOLD_RAIL + 1, `턱만 걸침 — 쌓지 않음 ${t.IH}`); }
  assert.ok(model({ ...Q, TP_P: 40 }).warn.some(w => w[0] === 'error' && w[1].startsWith('택트가')), '택트 간격이 PCB 보다 크면 오류');
  for (const d of DEFS.filter(d => ['택트 PCB', '바닥 배터리'].includes(d[0]))) for (const v of d[8] ? d[8].map(o => o[0]) : [d[3], d[4]]) for (const node of Object.values(model({ ...Q, [d[1]]: v }).bodies)) meshOf(node); }
// 끼움 결합(JOIN 1): 자석·기둥 없음, 걸쇠가 아랫조각과 한 덩어리, 돌기가 윗조각 홈에 들어가도 두 조각이 겹치지 않음. 18650·리튬폴리머는 마주 보는 벽마다 걸쇠
for (const pw of [0, 1, 2]) { const Q = { ...defaults(pw), JOIN: 1 }, h = model(Q);
  assert.ok(!errs2(h).length, `끼움 ${pw} 오류: ` + errs2(h).join(' / '));
  assert.ok(!h.L.mags.length && h.L.snaps.length >= 2, `끼움 ${pw} 걸쇠 ${h.L.snaps.length}`);
  if (pw) assert.ok([0, 1, 2, 3].every(k => h.L.snaps.some(q => q.k === k)), `끼움 ${pw}: 네 벽 모두 걸쇠`);
  const B = meshOf(h.bodies.Bottom); assert.ok(B.genus >= 0, `끼움 ${pw} 아랫조각 genus ${B.genus}`);
  assert.ok(meshOf({ t: 'and', c: [h.bodies.Top, h.bodies.Bottom] }).volume < 0.5, `끼움 ${pw} 두 조각 겹침`);
  assert.ok(meshOf(h.bodies.Bottom).volume > meshOf(model({ ...Q, SNAP_N: 1 }).bodies.Bottom).volume - 1e-6, '걸쇠 수'); }
// 걸쇠 직접 배치(SNAP_MODE 1): 자동 자리를 그대로 옮기면 같은 결과, 손가락 홈·C6L 뒤로 끌면 오류, 같은 벽에 붙으면 오류. 전원 스위치 90° 회전
{ const Q = defaults(2), a = layout(Q), M = { ...Q, SNAP_MODE: 1, SNAP_CNT: a.snaps.length };
  a.snaps.forEach((q, i) => { [M[`J${i + 1}_X`], M[`J${i + 1}_Y`]] = q.pt; });
  const h = model(M); assert.deepEqual(h.L.snaps.map(q => [q.k, q.a]), a.snaps.map(q => [q.k, q.a]), '직접 = 자동 자리');
  assert.ok(!errs2(h).length && meshOf({ t: 'and', c: [h.bodies.Top, h.bodies.Bottom] }).volume < 0.5, '직접 배치 형상');
  assert.ok(model({ ...M, J1_X: Q.BOX_L / 2, J1_Y: 1 }).warn.some(w => w[0] === 'error' && w[1].startsWith('걸쇠 1 자리')), '손가락 홈 자리 오류');
  assert.ok(model({ ...M, J2_X: M.J1_X + 3, J2_Y: M.J1_Y }).warn.some(w => w[0] === 'error' && w[1].includes('과 붙음')), '걸쇠끼리 붙음 오류');
  const r = layout({ ...Q, SLD_ROT: 90 }).sld; assert.ok(r.holes[0][0] === r.holes[1][0] && Math.abs(r.slot[3] - r.slot[1] - Q.SLD_L) < 1e-9, '스위치 90° — Y 로 길게');
  assert.ok(meshOf(model({ ...Q, SLD_ROT: 90, SLD_X: 50, SLD_Y: 30, C6L_Y: 33, PCB_CY: 8.25 }).bodies.Top).genus >= 0); }
// 외부 충전 단자(리튬폴리머 기본 켬): 아랫조각 +Y 벽, 구멍이 뚫리고 단자가 케이스에 안 파고듦. C6L 쪽으로 옮기면 오류, 높이가 이음선을 넘으면 오류
{ const Q = defaults(2), h = model(Q), e = h.L.ext;
  assert.ok(e && e.k === 1 && !h.warn.some(w => w[0] === 'error'), '충전 단자 기본');
  assert.ok(meshOf({ t: 'and', c: [add(h.bodies.Top, h.bodies.Bottom), h.refs.REF_ext] }).volume < 0.5, '충전 단자가 케이스에 파고듦');
  assert.ok(meshOf(h.bodies.Bottom).genus >= 0 && meshOf(h.bodies.Bottom).volume < meshOf(model({ ...Q, EXT_HP: 0 }).bodies.Bottom).volume + 1000, '충전 단자 형상');
  assert.ok(model({ ...Q, EXT_A: 40, EXT_Z: 6 }).warn.some(w => w[0] === 'error' && w[1].includes('C6L')) && !model({ ...Q, EXT_A: 40 }).warn.some(w => w[1].includes('C6L(+Grove 자리) 와 겹침')), '충전 단자-C6L: 밑으로 지나면 괜찮고 높으면 겹침');
  { const me = meshOf(h.refs.REF_ext); let ymax = -1e9; for (let i = 1; i < me.pos.length; i += 3) ymax = Math.max(ymax, me.pos[i]);
    assert.ok(ymax <= h.L.IY + Q.WALL + 1e-6, `충전 단자 플랜지가 벽 밖으로 ${(ymax - h.L.IY - Q.WALL).toFixed(2)}mm`); }   // 2026-11-25: 1.5 묻혀 튀어나오지 않음
  assert.ok(model({ ...Q, EXT_REC: 0.5 }).warn.some(w => w[1].includes('튀어나옴')), '덜 묻히면 경고');
  assert.ok(model({ ...Q, EXT_Z: 12 }).warn.some(w => w[0] === 'error' && w[1].includes('이음선')), '충전 단자-이음선');
  for (const k of [0, 2, 3]) meshOf(model({ ...Q, EXT_WALL: k, EXT_A: 30 }).bodies.Bottom); }
{ const t = model({ ...defaults(2), SEAM_MODE: 2 });   // 이음선 = SMA 중심 → 윗조각 반원 홈, C6L 을 곧게
  assert.ok(Math.abs(t.L.ZS - t.L.smaZ) < 1e-9 && t.warn.some(w => w[1].includes('위에서 곧게')) && meshOf({ t: 'and', c: [t.bodies.Bottom, t.refs.REF_C6L] }).volume < 0.5, '안테나 중심 이음선');
  assert.ok(meshOf({ t: 'and', c: [t.bodies.Top, t.bodies.Bottom] }).volume < 0.5 && meshOf(t.bodies.Bottom).genus >= 0, '안테나 중심 이음선 형상'); }
{ const t = model({ ...defaults(2), JOIN: 1, SNAP_H: 16 }); assert.ok(t.L.snapH < 16 && t.L.ZS + t.L.snapH <= t.L.IH - 0.8 + 1e-9 && t.warn.some(w => w[1].includes('로 줄임')), '걸쇠 높이 자동 줄임'); }
for (const d of DEFS) for (const v of d[8] ? d[8].map(o => o[0]) : [d[3], d[4]]) for (const node of Object.values(model({ ...P, [d[1]]: v }).bodies)) meshOf(node);
console.log(`바깥 ${m.L.outer.map(v => v.toFixed(1)).join('×')} mm, 스토퍼 ${m.L.stops.length}개, 경고 ${m.warn.length}건 — ok`);
