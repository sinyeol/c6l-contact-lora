// node case/verify.mjs [params.json …] — 설정값대로 STL 이 만들어지는지 실측 검사
// 브라우저와 같은 경로(model → manifold → stl(), 뚜껑은 출력 자세로 뒤집음)로 STL 바이트를 만들고, 그 STL 을 다시 읽어
// z 높이별 단면을 잘라 구멍·기둥의 중심·지름과 부품 바깥 크기를 layout(L) 이 말하는 값과 맞춘다. 남는 구멍(설정에 없는 것)도 보고한다.
// 인자가 없으면 기본값과 주요 선택지(회전·가운데 키·캡·고정·결합·USB 방식)를 하나씩 바꾼 조합을 돈다.
import { readFileSync } from 'node:fs';
import { defaults, model, M3_CLEAR, C6L } from './core.js';
import { initCsg, meshOf, stl } from './csg.js';

const TOL_C = 0.1, TOL_D = 0.2, TOL_BB = 0.05;

// 바이너리 STL → {pos, idx}(정점 공유 없음). stl() 이 바닥을 z=0 으로 내린 만큼(z0) 올리고, unmap 으로 출력 자세를 조립 자세로 되돌린다
function readStl(buf, z0, unmap = (x, y, z) => [x, y, z]) {
  const dv = new DataView(buf), n = dv.getUint32(80, true), pos = new Float64Array(n * 9);
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) {
    const o = 84 + t * 50 + 12 + k * 12, p = unmap(dv.getFloat32(o, true), dv.getFloat32(o + 4, true), dv.getFloat32(o + 8, true) + z0);
    pos.set(p, t * 9 + k * 3);
  }
  return { pos, idx: Uint32Array.from({ length: n * 3 }, (_, i) => i) };
}

// z 평면 단면 → 닫힌 고리 [{A(부호), c, d(면적 지름), bb}]
export function slice({ pos, idx }, z) {
  z += 1.234e-4;   // 정점 높이에 딱 걸리면 선분이 빠져 고리가 끊긴다
  const segs = [], P = i => [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]];
  for (let t = 0; t < idx.length; t += 3) {
    const v = [P(idx[t]), P(idx[t + 1]), P(idx[t + 2])], pts = [];
    for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3];
      if ((a[2] - z) * (b[2] - z) < 0) {   // 이웃 삼각형이 같은 모서리를 반대로 돌아도 같은 점이 나오게 끝점 순서를 고정
        const [p, q] = a[2] < b[2] ? [a, b] : [b, a], s = (z - p[2]) / (q[2] - p[2]); pts.push([p[0] + s * (q[0] - p[0]), p[1] + s * (q[1] - p[1])]); } }
    if (pts.length !== 2) continue;
    // 방향: 바깥 법선 n 의 왼쪽에 살이 오도록 (−n_y, n_x) 쪽으로 → 살 바깥 고리 = 반시계(+), 구멍 = 시계(−)
    const u = v[1].map((x, i) => x - v[0][i]), w = v[2].map((x, i) => x - v[0][i]), nx = u[1] * w[2] - u[2] * w[1], ny = u[2] * w[0] - u[0] * w[2];
    segs.push((pts[1][0] - pts[0][0]) * -ny + (pts[1][1] - pts[0][1]) * nx >= 0 ? pts : [pts[1], pts[0]]);
  }
  const key = p => p[0].toFixed(3) + ',' + p[1].toFixed(3), from = new Map();
  segs.forEach((s, i) => (from.get(key(s[0])) ?? from.set(key(s[0]), []).get(key(s[0]))).push(i));
  const used = new Uint8Array(segs.length), loops = [];
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    const loop = [segs[i][0]]; let cur = i;
    for (;;) { used[cur] = 1; const e = segs[cur][1]; loop.push(e);
      const n = (from.get(key(e)) ?? []).find(j => !used[j]); if (n === undefined) break; cur = n; }
    let A = 0, cx = 0, cy = 0;
    for (let k = 0; k < loop.length - 1; k++) { const [x0, y0] = loop[k], [x1, y1] = loop[k + 1], c = x0 * y1 - x1 * y0; A += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c; }
    A /= 2; if (Math.abs(A) < 1e-3) continue;
    const xs = loop.map(p => p[0]), ys = loop.map(p => p[1]);
    loops.push({ A, c: [cx / (6 * A), cy / (6 * A)], d: 2 * Math.sqrt(Math.abs(A) / Math.PI), bb: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], pts: loop });
  }
  return loops.sort((a, b) => Math.abs(b.A) - Math.abs(a.A));
}

const f2 = v => v.toFixed(2), fp = p => `(${f2(p[0])}, ${f2(p[1])})`;
const near = (a, b, t) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= t;

// 한 부품의 한 높이: want = 구멍 [{n, c, d}] (d 없으면 bb 로 비교: {n, bb}), outer = 바깥 bb, islands = 따로 떨어진 섬(기둥)
function checkSlice(fail, part, me, z, { holes = [], outer, islands = [], extra = true }) {
  const loops = slice(me, z), tag = `${part} z=${f2(z)}`;
  if (!loops.length) return fail(`${tag}: 단면 없음`);
  const sOut = Math.sign(loops[0].A), hs = loops.filter(l => Math.sign(l.A) !== sOut), solids = loops.filter(l => Math.sign(l.A) === sOut);
  if (outer && loops[0].bb.some((v, i) => outer[i] !== null && Math.abs(v - outer[i]) > TOL_BB)) fail(`${tag}: 바깥 ${loops[0].bb.map(f2)} ≠ 설정 ${outer.map(f2)}`);
  const left = new Set(hs);
  for (const w of holes) {
    const hit = hs.find(l => w.bb ? l.bb.every((v, i) => Math.abs(v - w.bb[i]) <= TOL_BB * 4) : near(l.c, w.c, TOL_C) && Math.abs(l.d - w.d) <= TOL_D);
    if (hit) { left.delete(hit); continue; }
    const cl = hs.filter(l => near(l.c, w.c ?? [(w.bb[0] + w.bb[2]) / 2, (w.bb[1] + w.bb[3]) / 2], 3)).map(l => `${fp(l.c)} Ø${f2(l.d)}`);
    fail(`${tag}: ${w.n} 없음 — 설정 ${w.c ? fp(w.c) + ' Ø' + f2(w.d) : 'bb ' + w.bb.map(f2)}${cl.length ? ', 근처: ' + cl.join(' / ') : ''}`);
  }
  for (const w of islands) if (!solids.some(l => near(l.c, w.c, TOL_C) && Math.abs(l.d - w.d) <= TOL_D)) fail(`${tag}: ${w.n} 기둥 없음 — 설정 ${fp(w.c)} Ø${f2(w.d)}`);
  if (extra) for (const l of left) fail(`${tag}: 설정에 없는 구멍 ${fp(l.c)} Ø${f2(l.d)} bb ${l.bb.map(f2)}`);
}

export function verify(P, meshes) {
  const m = model(P), L = m.L, fails = [], fail = s => fails.push(s);
  const { IX, IY, IH, ZD0, ZD1 } = L, W = P.WALL, top = IH + P.LID_T, B = P.COVER_FIX === 1, J = P.JOINT === 1, u = L.usbc;
  const circ = (n, cs, d) => cs.map((c, i) => ({ n: `${n}${cs.length > 1 ? i + 1 : ''}`, c, d }));
  const plateBB = [P.FIT, P.FIT, IX - P.FIT, IY - P.FIT], shellBB = [-W, -W, IX + W, IY + W];
  // 적층형 외피: 윗·아랫면 테두리 R 안쪽 높이 h 에서 바깥이 R − √(R² − (R − h)²) 만큼 들어간다
  const shellAt = z => { const h = Math.min(top - z, z + P.FLOOR), R = top - z < z + P.FLOOR ? L.rT : L.rB, d = h < R ? R - Math.sqrt(R * R - (R - h) ** 2) : 0;
    return [-W + d, -W + d, IX + W - d, IY + W - d]; };
  const { Lid, Body, Shelf, Cover, Keys } = meshes;
  const colTop = IH - L.lidBoss;

  // 전원 스위치: 윗면·밑면 = 창(인서트 구멍은 밑에서 막힌 구멍이라 윗면엔 없다), 밑면은 인서트 구멍이 뚜껑까지 올라올 때만
  const sldHoles = under => !L.sld ? [] : [{ n: '전원 스위치 창', bb: L.sld.slot },
    ...(under && IH - L.sld.h + P.INS2_L + 0.3 > zb ? circ('전원 스위치 인서트 구멍', L.sld.holes, P.INS2_HOLE) : [])];
  // 뚜껑 윗면 바로 밑: 버튼·C6L 버튼·OLED 창·(자석 고정이면) 모서리 볼트 머리 자리
  const zt = top - 0.2, off = (zt - IH - P.MASK_T) / Math.tan(P.MASK_SLOPE * Math.PI / 180);
  checkSlice(fail, '뚜껑(윗면 밑)', Lid, zt, { holes: [   // 바깥은 윗면 테두리 R 로 줄어 있어 밑면 쪽에서 잰다
    ...circ('버튼 구멍', L.keys, P.BTN_HOLE_D), ...circ('C6L 버튼 구멍', [L.ubtn], P.UBTN_D),
    { n: 'OLED 창', bb: [L.oled[0] - P.OLED_WX / 2 - Math.max(off, 0), L.oled[1] - P.OLED_WY / 2 - Math.max(off, 0), L.oled[0] + P.OLED_WX / 2 + Math.max(off, 0), L.oled[1] + P.OLED_WY / 2 + Math.max(off, 0)] },
    ...(B ? [] : circ('모서리 볼트 머리 자리', L.cols, P.LID_CB_D)), ...sldHoles(false)] });
  // 뚜껑 밑면 바로 위: 버튼(출력 캡이면 턱 홈)·레고 핀 탭·모서리 인서트/볼트 구멍
  const zb = IH + Math.min(0.3, P.LID_T / 4);
  checkSlice(fail, '뚜껑(밑면 위)', Lid, zb, { outer: J ? [null, ...plateBB.slice(1)] : shellAt(zb), extra: false, holes: [   // 끼움형: −X 는 SMA 혀가 외피까지 나온다
    ...circ(L.cap ? '캡 턱 홈' : '버튼 구멍', L.keys, L.cap ? 2 * L.cap.rr : P.BTN_HOLE_D), ...circ('C6L 버튼 구멍', [L.ubtn], P.UBTN_D),
    ...(P.PIN_TAP ? circ('레고 핀 탭', L.pins, P.PIN_TAP) : []),
    ...circ(B ? '모서리 인서트 구멍' : '모서리 볼트 구멍', L.cols, B ? P.INS3_HOLE : M3_CLEAR), ...sldHoles(true)] });
  // 전원 스위치 인서트 기둥: 기둥 가운데 높이 — 기둥 지름·인서트 구멍
  if (L.sld?.h > 0.3) checkSlice(fail, '뚜껑(스위치 기둥)', Lid, IH - L.sld.h / 2, { extra: false, islands: circ('스위치 인서트 기둥', L.sld.holes, L.sld.bd), holes: circ('전원 스위치 인서트 구멍', L.sld.holes, P.INS2_HOLE) });
  // 기둥 높이: 기둥 밑면 바로 아래엔 기둥이 없어야 한다
  if (L.sld) { const z = IH - L.sld.h - 0.15, ls = slice(Lid, z);
    if (ls.some(l => L.sld.holes.some(h => near(l.c, h, 0.3)) && Math.abs(l.d - L.sld.bd) < 0.5)) fail(`뚜껑 z=${f2(z)}: 스위치 인서트 기둥이 설정(뚜껑 밑 ${f2(L.sld.h)})보다 길다`); }
  // PCB 기둥: 기둥 끝 바로 위(인서트 구멍 안)
  const zs = IH - L.PCB_GAP + 0.5;
  const free = c => c[0] - P.STANDOFF_D / 2 > P.FIT && c[1] - P.STANDOFF_D / 2 > P.FIT && c[0] + P.STANDOFF_D / 2 < IX - P.FIT && c[1] + P.STANDOFF_D / 2 < IY - P.FIT;
  checkSlice(fail, '뚜껑(PCB 기둥)', Lid, zs, { extra: false, holes: circ('PCB 기둥 인서트 구멍', L.stand, P.INS3_HOLE),
    islands: circ('PCB 기둥', L.stand.filter(free), P.STANDOFF_D) });   // 벽에 걸친 기둥은 끼움 판 윤곽으로 잘려 원이 아니다
  // 레고 핀
  if (P.PIN_LEN > 1) checkSlice(fail, '뚜껑(레고 핀)', Lid, IH - P.PIN_LEN / 2, { extra: false, islands: circ('레고 핀', L.pins, P.PIN_D), holes: P.PIN_TAP ? circ('레고 핀 탭', L.pins, P.PIN_TAP) : [] });

  // 격판: 판 가운데
  checkSlice(fail, '격판', Shelf, (ZD0 + ZD1) / 2, { outer: plateBB, holes: [
    ...(u.mode >= 2 ? [{ n: '케이블 구멍', bb: u.cable }] : []),
    ...(u.mode === 0 ? [{ n: 'USB-C 구멍', bb: u.slot }, ...circ('USB-C 인서트 구멍', u.holes, P.INS2_HOLE)] : []),
    ...(P.PIN_TAP ? circ('C6L 볼트 머리 자리', L.pins, 8) : []),
    ...(B ? circ('모서리 볼트 구멍', L.cols, M3_CLEAR) : [])], extra: B });   // 자석 고정이면 귀퉁이가 기둥 모양으로 파여 바깥 고리에 붙는다

  // 통: 배터리 칸 가운데 높이 — 바깥 크기, 안쪽 공간
  let zm = J ? Math.max(ZD0 / 2, 0.5) : (Math.max(L.ZS, 0) + ZD0) / 2;
  const hc = L.chg;   // 충전 구멍 높이에서는 벽이 뚫려 바깥·안쪽 고리가 하나로 이어진다 → 구멍 아래(없으면 위)에서 잰다
  if (hc && zm > hc.z0 - 0.3 && zm < hc.z1 + 0.3) zm = hc.z0 > (J ? 0 : L.ZS) + 1 ? (Math.max(J ? 0 : L.ZS, 0) + hc.z0) / 2 : (hc.z1 + ZD0) / 2;
  const bl = slice(Body, zm), sOut = Math.sign(bl[0]?.A);
  if (!bl.length) fail(`통 z=${f2(zm)}: 단면 없음`); else {
  if (bl[0].bb.some((v, i) => Math.abs(v - shellAt(zm)[i]) > TOL_BB)) fail(`통 z=${f2(zm)}: 바깥 ${bl[0].bb.map(f2)} ≠ 설정 ${shellBB.map(f2)}`);
  const cav = bl.find(l => Math.sign(l.A) !== sOut);
  if (!cav || cav.bb.some((v, i) => Math.abs(v - [0, 0, IX, IY][i]) > TOL_BB)) fail(`통 z=${f2(zm)}: 안쪽 ${cav?.bb.map(f2)} ≠ 설정 ${[0, 0, IX, IY].map(f2)}`); }
  // 충전 구멍: 구멍 높이 안에서는 앞 바깥면(y=−W) 단면점이 양끝 x0·x1 에만 있고 그 사이엔 없다
  if (hc) {
    const at_ = z => !J && z < L.ZS ? Cover : Body;   // 적층형: 이음선(ZS) 밑은 바닥 벽
    const front = z => slice(at_(z), z).flatMap(l => l.pts).filter(p => Math.abs(p[1] + W) < 0.01).map(p => p[0]);
    for (const z of [hc.z0 + 0.3, (hc.z0 + hc.z1) / 2, hc.z1 - 0.3]) {
      // 귀퉁이 R: 윗·아랫변에서 h 떨어진 높이에선 양끝이 r − √(r² − (r − h)²) 만큼 들어간다(곡선은 다각형이라 0.1 허용)
      const h = Math.min(z - hc.z0, hc.z1 - z), d = h < hc.r ? hc.r - Math.sqrt(hc.r ** 2 - (hc.r - h) ** 2) : 0, a = hc.x0 + d, b = hc.x1 - d;
      const xs = front(z), tol = d ? 0.1 : TOL_BB, at = v => xs.some(x => Math.abs(x - v) <= tol);
      if (!at(a) || !at(b) || xs.some(x => x > a + tol && x < b - tol)) fail(`통 z=${f2(z)}: 충전 구멍 x ${f2(hc.x0)}~${f2(hc.x1)} 이 앞벽에 없음`);
    }
    // 위·아래: 벽이 이어져 있으면 안쪽 공간이 따로 떨어진 고리(bb = 0,0,IX,IY)로 나온다
    for (const z of [hc.z0 - 0.3, hc.z1 + 0.3]) if (z > (J ? -P.FLOOR : 0) + 0.3 && z < IH - 0.3 && (J || Math.abs(z - L.ZS) > 0.3)) {
      const ls = slice(at_(z), z), so = Math.sign(ls[0]?.A);
      if (!ls.some(l => Math.sign(l.A) !== so && l.bb.every((v, i) => Math.abs(v - [0, 0, IX, IY][i]) <= TOL_BB))) fail(`통 z=${f2(z)}: 충전 구멍(${f2(hc.z0)}~${f2(hc.z1)}) 밖인데 앞벽이 뚫려 있음`);
    }
  }
  // 통 높이 = 외피(끼움형) 또는 ZS~IH
  const zr = [Math.min(...Body.pos.filter((_, i) => i % 3 === 2)), Math.max(...Body.pos.filter((_, i) => i % 3 === 2))];
  const zWant = J ? [-P.FLOOR, top] : [L.ZS, IH];
  // 끼움형에서 윗·아랫면 테두리 R 이 벽보다 크면 통 끝이 칼날처럼 얇아져 끝 0.2 안쪽에서 끝난다(판이 곡면을 잇는다)
  const edgeTol = i => J && (i ? L.rT : L.rB) > W ? 0.2 : TOL_BB;
  if (zr.some((v, i) => (i ? zWant[i] - v : v - zWant[i]) > edgeTol(i) || (i ? v - zWant[i] : zWant[i] - v) > TOL_BB)) fail(`통 높이 ${zr.map(f2)} ≠ 설정 ${zWant.map(f2)}`);

  // 바닥: 판 가운데 — 볼트 구멍
  const zc = -P.FLOOR / 2 + (B ? P.LID_CB_H / 2 : 0);
  checkSlice(fail, '바닥', Cover, zc, { outer: J ? plateBB : shellAt(zc), extra: false, holes: B ? circ('볼트 구멍', L.cols, M3_CLEAR) : [] });

  // 버튼 캡(출력): 머리 지름·위치
  if (L.cap && Keys) checkSlice(fail, '버튼 캡(윗면)', Keys, top + P.CAP_PROUD - P.CAP_TOP_T / 2, { islands: circ('캡 머리', L.keys, 2 * L.cap.r), holes: [] });
  if (L.cap && Keys) checkSlice(fail, '버튼 캡(턱)', Keys, IH + P.CAP_FL_T / 2, { islands: circ('캡 턱', L.keys, 2 * L.cap.rf), holes: circ('스템 구멍', L.keys, 2 * L.cap.rs) });
  return { fails, L, errors: m.warn.filter(w => w[0] === 'error').map(w => w[1]) };
}

// 브라우저와 같은 STL 바이트 → 다시 읽기(뚜껑은 출력 자세 (x,-y,-z) 를 되돌림)
export function meshesFromStl(P) {
  const m = model(P), out = {};
  for (const [n, node] of Object.entries(m.bodies)) {
    const flip = n === 'Lid', me = meshOf(node), zs = me.pos.filter((_, i) => i % 3 === 2);
    const buf = stl(me, flip ? (x, y, z) => [x, -y, -z] : undefined);
    // z 위치만 조립 자세로 되돌린다(stl 이 출력 바닥을 z=0 으로 옮김) — XY·높이 차는 STL 바이트 그대로 잰다
    out[n] = readStl(buf, flip ? -Math.max(...zs) : Math.min(...zs), flip ? (x, y, z) => [x, -y, -z] : undefined);
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await initCsg();
  const D = defaults(), SW = { ...D, SLD_L: 6.6, SLD_Y: 61.5 };   // 기본 배치는 앞쪽에 PCB 가 있어 스위치는 뒤 왼쪽에서 잰다
  const cases = process.argv.length > 2
    ? process.argv.slice(2).map(f => [f, { ...D, ...JSON.parse(readFileSync(f)) }])
    : [['기본값', D], ['전원 스위치(SLD_L=6.6, 뒤 왼쪽)', SW], ...[['PCB_ROT', [0, 90, 180, 270]], ['MID_KEY', [1]], ['BTN_CAP', [0, 1]], ['COVER_FIX', [1]], ['JOINT', [0]], ['USB_MODE', [0, 1, 2]], ['PIN_TAP', [0]]]
      .flatMap(([k, vs]) => vs.map(v => [`${k}=${v}`, { ...D, [k]: v }]))];
  let bad = 0;
  for (const [name, P] of cases) {
    const { fails, L, errors } = verify(P, meshesFromStl(P));
    const keys = L.keys.map(fp).join(' ');
    if (errors.length) { console.log(`- ${name} — 설정 오류라 건너뜀: ${errors.join(' / ')}`); continue; }   // 앱도 빨간 오류로 막는 조합
    console.log(`${fails.length ? '✗' : '✓'} ${name} — 버튼 ${keys}`);
    for (const f of fails) console.log('    ' + f);
    bad += fails.length;
  }
  // 검사기 자체 확인: 일부러 틀린 STL(버튼 PCB 1mm 이동, 버튼 구멍 +0.5, 바닥 볼트 구멍 없앰)은 반드시 잡아야 한다
  for (const [n, d, base = D] of [['PCB_CX +1', { PCB_CX: D.PCB_CX + 1 }], ['BTN_HOLE_D +0.5', { BTN_HOLE_D: D.BTN_HOLE_D + 0.5 }], ['OLED_WX +1', { OLED_WX: D.OLED_WX + 1 }], ['CBL_W +2', { CBL_W: D.CBL_W + 2 }], ['CHG_X +1', { CHG_X: D.CHG_X + 1 }], ['CHG_DZ +1', { CHG_DZ: D.CHG_DZ + 1 }], ['SLD_X +1', { SLD_X: D.SLD_X + 1 }, SW], ['SLD_HOLE_P +1', { SLD_HOLE_P: D.SLD_HOLE_P + 1 }, SW], ['INS2_L +1', { INS2_L: D.INS2_L + 1 }, SW]]) {
    const caught = verify(base, meshesFromStl({ ...base, ...d })).fails.length;
    console.log(`${caught ? '✓' : '✗'} 검사기 확인: ${n} 인 STL 을 ${base === D ? '기본값' : '스위치 조합'}과 비교 → 어긋남 ${caught}건${caught ? '' : ' (못 잡음!)'}`);
    if (!caught) bad++;
  }
  console.log(bad ? `어긋남 ${bad}건` : '모두 설정과 일치');
  process.exitCode = bad ? 1 : 0;
}
