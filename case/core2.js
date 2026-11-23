// 2조각 설계안(2026-11-24) — 4조각 설계(core.js)는 그대로 두고 따로 둔다. 파라미터 → 배치(L) → 검사 → CSG 트리. DOM 없음.
// 부품: Top(뚜껑 + 벽 한 덩어리, C6L·버튼 PCB 를 밑에 매단다, 뒤집어 출력) / Bottom(바닥판 + 낮은 벽, 배터리를 위에서 넣는다) / Keys(출력 캡일 때).
// 격판·전원 스위치·패널 USB-C 가 없다: 보조배터리 케이블을 C6L USB-C 에 바로 꽂고, 두 조각은 자석 6개(네 귀퉁이 + −X·+X 벽)로 붙는다.
// 격판이 없으므로 윗조각에서 내려온 스토퍼 기둥이 배터리 윗면 바로 위(STOP_GAP)에서 멈춰, 배터리가 떠도 C6L·PCB 에 닿지 않게 막는다.
// 좌표·트리 노드는 core.js 와 같다(X 길이, Y 깊이, Z 위, 바닥판 윗면 앞-왼쪽 안쪽 모서리 = 원점).
import { DEFS as DEFS4, C6L, PCB, box, cyl, add, sub, and, rbox, vcyl, rect, overlap, sq } from './core.js';
export { C6L, PCB };

const RIB_R = 1.5;   // 배터리 누름 리브 끝 반지름(core.js 와 같은 값)
const D4 = Object.fromEntries(DEFS4.map(d => [d[1], d]));
// core.js 항목을 그대로 쓰거나 {자리: 값} 만 바꿔 쓴다(0 그룹, 2 라벨, 3 min, 4 max, 7 기본값)
const re = (k, patch = {}) => Object.assign([...D4[k]], patch);
const g = (grp, ...ks) => ks.map(k => re(k, { 0: grp }));

export const DEFS = [
  ...g('케이스', 'WALL', 'LID_T', 'FLOOR', 'R_OUT', 'TOP_R', 'BOT_R', 'CLR'),
  ['케이스', 'SEAM_H', '아랫조각 높이 (바깥 밑면 ~ 이음선)', 4, 30, 0.5, 'mm', 10],
  ['케이스', 'LIP_H', '이음 턱 높이 (아랫조각 벽 안쪽 절반이 올라와 윗조각에 끼움, 0 = 없음)', 0, 4, 0.5, 'mm', 2],
  re('FIT', { 0: '케이스', 2: '이음 턱 틈(한 면)' }),
  re('NOTCH_R', { 0: '케이스', 2: '이음선 손가락 홈 반지름 (앞 −Y 벽 가운데)' }),
  ...g('배터리', 'BAT_L', 'BAT_W', 'BAT_T'),
  re('BAT_GAP', { 0: '배터리', 2: '배터리 윗면 ~ C6L·PCB 가장 낮은 곳' }),
  ...g('배터리', 'CABLE_BAY', 'EXTRA_Y'),
  re('RIB_PRESS', { 0: '배터리', 2: '배터리 누름 리브 조임 (아랫조각 앞·뒤 벽, 0 = 없음)' }),
  ...g('배터리', 'CHG_W', 'CHG_H', 'CHG_R', 'CHG_X', 'CHG_DZ'),
  ['배터리 스토퍼', 'STOP_D', '스토퍼 기둥 지름 (윗조각 → 배터리 윗면, C6L·PCB 를 피해 자동 배치)', 3, 12, 0.5, 'mm', 6],
  ['배터리 스토퍼', 'STOP_GAP', '스토퍼 끝 ~ 배터리 윗면 (− = 누름)', -0.5, 2, 0.05, 'mm', 0.2],
  re('COL_D', { 0: '자석', 2: '자석 기둥 지름' }),
  ...g('자석', 'MAG_D', 'MAG_T'),
  ['자석', 'MAG_SY', '옆 자석 위치 Y (−X·+X 벽 2개, 드래그)', 0, 120, 0.5, 'mm', 16],
  re('C6L_Y', { 7: 36 }),   // 4조각 기본 44.5 는 C6L USB-C 플러그 자리(+Y 12)가 벽에 막힌다
  ...g('C6L', 'OLED_WX', 'OLED_WY', 'MASK_T', 'MASK_SLOPE', 'UBTN_D', 'SMA_FROM_FRONT', 'SMA_HOLE_D', 'ANT_D', 'SMA_WALL',
    'ANT_LORA_L', 'ANT_WIFI_L', 'ANT_FOLD', 'PIN_D', 'PIN_LEN', 'PIN_TAP', 'GROVE_CLR'),
  re('PLUG_L', { 2: 'C6L USB-C 옆(+Y) 플러그 자리 — 보조배터리 케이블을 바로 꽂음(ㄱ자 기준)' }),
  ...g('버튼 PCB', 'PCB_CX', 'PCB_CY', 'PCB_ROT', 'MID_KEY', 'SW_H', 'BTN_HOLE_D', 'BTN_PROUD', 'BTN_CAP', 'CAP_STOP_H', 'CAP_TIP_H',
    'CAP_PROUD', 'CAP_TOP_T', 'CAP_FL_T', 'CAP_FL_W', 'CAP_CLR', 'STEM_D', 'UNDER_PCB', 'STANDOFF_D'),
  re('INS3_HOLE', { 0: '인서트·볼트' }),
  re('INS3S_L', { 0: '인서트·볼트', 2: 'PCB 기둥 M3 인서트 길이' }),
];
export const defaults = () => Object.fromEntries(DEFS.map(d => [d[1], d[7]]));

export function layout(P) {
  const BAY = Math.max(P.COL_D, P.CABLE_BAY), W = P.WALL, cr = P.COL_D / 2;
  const L = { BAY, IX: P.COL_D + 2 * P.CLR + P.BAT_L + BAY, IY: P.BAT_W + 2 * P.CLR + P.EXTRA_Y };
  const { IX, IY } = L;
  L.bat = [P.COL_D + P.CLR, P.CLR, P.COL_D + P.CLR + P.BAT_L, P.CLR + P.BAT_W];
  L.PCB_GAP = P.BTN_CAP === 2 ? P.CAP_STOP_H : P.SW_H - P.LID_T - (P.BTN_CAP ? P.CAP_PROUD - P.CAP_TOP_T : P.BTN_PROUD);
  L.swTop = P.BTN_CAP === 2 ? P.CAP_TIP_H : P.SW_H;
  L.cap = P.BTN_CAP === 1 ? { r: P.BTN_HOLE_D / 2 - P.CAP_CLR, rf: P.BTN_HOLE_D / 2 + P.CAP_FL_W, rr: P.BTN_HOLE_D / 2 + P.CAP_FL_W + P.CAP_CLR, rs: P.STEM_D / 2 + 0.15 } : null;
  L.ZB = P.BAT_T + P.BAT_GAP;                                   // C6L·PCB(리드 포함) 가장 낮은 곳
  L.IH = L.ZB + Math.max(C6L.T, L.PCB_GAP + PCB.T + P.UNDER_PCB);   // 안쪽 높이(바닥판 윗면 ~ 뚜껑 밑면)
  L.ZS = Math.min(Math.max(P.SEAM_H - P.FLOOR, 1), L.IH - P.LIP_H - 3);   // 이음선 높이
  L.zStop = P.BAT_T + P.STOP_GAP;                               // 스토퍼 끝
  if (P.CHG_W > 0) { const xc = IX + W - P.CHG_X, z1 = P.BAT_T / 2 + P.CHG_DZ + P.CHG_H / 2; L.chg = { x0: xc - P.CHG_W / 2, x1: xc + P.CHG_W / 2, z0: z1 - P.CHG_H, z1, r: Math.min(P.CHG_R, P.CHG_W / 2, P.CHG_H / 2) }; }
  L.cols = [[cr, cr], [IX - cr, cr], [IX - cr, IY - cr], [cr, IY - cr]];
  L.side = [[cr, P.MAG_SY], [IX - cr, P.MAG_SY]];
  L.mags = [...L.cols, ...L.side];
  L.ribs = P.RIB_PRESS > 0 ? [0.25, 0.75].flatMap(f => [
    [L.bat[0] + P.BAT_L * f, L.bat[1] + P.RIB_PRESS - RIB_R, -1],
    [L.bat[0] + P.BAT_L * f, L.bat[3] - P.RIB_PRESS + RIB_R, IY + 1]]) : [];
  // C6L: SMA 끝을 −X 벽에 붙인다(4조각과 같음)
  const cy = P.C6L_Y, cy0 = cy - C6L.W / 2, gx = C6L.L;
  Object.assign(L, { c6l: [0, cy0, gx, cy0 + C6L.W], grove_x: gx,
    sma: [-1, 1].map(s => [cy + s * C6L.SMA_DX, L.IH - P.SMA_FROM_FRONT]),
    pins: [-1, 1].map(s => [gx - C6L.LEGO, cy + s * C6L.LEGO_DX]),
    oled: [gx - C6L.OLED, cy], ubtn: [gx - C6L.UBTN, cy] });
  L.c6lZone = [0, cy0, gx + P.GROVE_CLR, cy0 + C6L.W];
  L.smaDrop = P.PIN_LEN + 0.5;   // 윗조각이 한 덩어리라 C6L 을 레고 핀에 끼우며 올린다 → SMA 구멍을 밑으로 이만큼 길게
  L.maskOff = Math.max(P.LID_T - P.MASK_T, 0) / Math.tan(P.MASK_SLOPE * Math.PI / 180);
  const a = P.PCB_ROT * Math.PI / 180, ca = Math.round(Math.cos(a)), sa = Math.round(Math.sin(a)), pc = [P.PCB_CX, P.PCB_CY];
  const tr = (u, v) => [pc[0] + (u - PCB.L / 2) * ca - (v - PCB.W / 2) * sa, pc[1] + (u - PCB.L / 2) * sa + (v - PCB.W / 2) * ca];
  const hx = (ca ? PCB.L : PCB.W) / 2, hy = (ca ? PCB.W : PCB.L) / 2;
  L.pcb = [pc[0] - hx, pc[1] - hy, pc[0] + hx, pc[1] + hy];
  L.keysAll = PCB.KEYS.map(k => tr(k, PCB.W - PCB.KEY_FROM_TOP));
  L.keys = L.keysAll.filter((_, i) => i !== 1 || P.MID_KEY);
  L.stand = [PCB.HX, PCB.L - PCB.HX].flatMap(u => [PCB.HY, PCB.W - PCB.HY].map(v => tr(u, v)));
  L.pcbHdr = tr(PCB.L / 2, PCB.W - 1.6);
  // C6L 자체 USB-C(+Y 긴 면, Grove 끝에서 20.3) — 보조배터리 케이블 플러그 자리
  L.c6lUsb = [gx - C6L.USB, cy0 + C6L.W];
  L.plug = [L.c6lUsb[0] - 6, cy0 + C6L.W, L.c6lUsb[0] + 6, cy0 + C6L.W + P.PLUG_L];
  // 스토퍼: 배터리 윗면 4×3 격자 중 C6L(+Grove)·PCB·플러그 자리·자석 기둥과 1mm 이상 떨어진 자리만
  const occ = [L.c6lZone, L.pcb, L.plug, ...L.mags.map(c => sq(c, P.COL_D))], s = P.STOP_D + 2;
  L.stops = [0.125, 0.375, 0.625, 0.875].flatMap(fx => [0.15, 0.5, 0.85].map(fy => [L.bat[0] + P.BAT_L * fx, L.bat[1] + P.BAT_W * fy]))
    .filter(p => !occ.some(r => overlap(sq(p, s), r)));
  L.outer = [IX + 2 * W, IY + 2 * W, L.IH + P.LID_T + P.FLOOR];
  L.rT = Math.min(P.TOP_R, P.R_OUT - 0.5); L.rB = Math.min(P.BOT_R, P.R_OUT - 0.5);
  L.ri = Math.max(P.R_OUT - W, 0.3);
  const std = n => [3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 30, 35, 40].filter(v => v <= n).pop() ?? 3;
  L.bolts = { pcb: std(PCB.T + P.INS3S_L - 0.5), c6l: std(0.5 + C6L.T + P.LID_T - 1 - 0.5) };
  return L;
}

const inside = (r, L) => r[0] >= 0 && r[1] >= 0 && r[2] <= L.IX && r[3] <= L.IY;

export function check(P, L) {
  const W = [], err = m => W.push(['error', m]), warn = m => W.push(['warn', m]), info = m => W.push(['info', m]);
  const cols = L.cols.map(c => sq(c, P.COL_D)), side = L.side.map(c => sq(c, P.COL_D));
  if (L.PCB_GAP < 3.5) err(`PCB 가 뚜껑에 너무 붙음(${L.PCB_GAP.toFixed(1)}mm) — 스위치 몸통이 뚜껑에 닿는다. 스위치 높이·돌출을 확인`);
  for (const [n, r] of [['C6L(+Grove)', L.c6lZone], ['버튼 PCB', L.pcb]]) {
    if (!inside(r, L)) err(`${n} 가 안쪽을 벗어남`);
    if ([...cols, ...side].some(c => overlap(c, r))) err(`${n} 가 자석 기둥과 겹침${side.some(c => overlap(c, r)) ? ' — 옆 자석 위치 Y 를 바꿀 것' : ''}`);
  }
  if (overlap(L.c6lZone, L.pcb)) err('C6L 과 버튼 PCB 가 겹침');
  if (!inside(L.plug, L) || [...cols, ...side].some(c => overlap(c, L.plug)) || overlap(L.plug, L.pcb))
    err(`C6L USB-C 옆(+Y) 플러그 자리 ${P.PLUG_L}mm 가 막힘 — C6L 을 앞(−Y)으로 옮기거나 PCB·옆 자석을 비킬 것`);
  if (L.side[0][1] - P.COL_D / 2 < 0 || L.side[0][1] + P.COL_D / 2 > L.IY) err('옆 자석 기둥이 안쪽을 벗어남');
  else if (L.cols.some(c => Math.abs(c[1] - P.MAG_SY) < P.COL_D)) warn('옆 자석이 귀퉁이 자석과 붙음 — 자석끼리 너무 가깝다');
  if (L.chg) {
    const { x0, x1, z0 } = L.chg;
    if (x0 < 0 || x1 > L.IX || cols.some(c => overlap(c, [x0, 0, x1, 1]))) err('충전 구멍이 모서리 기둥에 걸리거나 앞벽을 벗어남 — 위치(+X 바깥면 거리)를 조정');
    if (L.ribs.some(([x, , wy]) => wy < 0 && x + RIB_R > x0 && x - RIB_R < x1)) err('충전 구멍이 앞벽 배터리 누름 리브와 겹침');
    if (z0 < 0) warn(`충전 구멍 밑변이 배터리 바닥보다 ${(-z0).toFixed(1)}mm 낮음 — 바닥판 가장자리까지 파인다`);
    if (Math.abs(L.IX / 2 - (x0 + x1) / 2) < P.NOTCH_R + (x1 - x0) / 2 + 1) warn('이음선 손가락 홈이 충전 구멍과 붙음');
  }
  if (L.ribs.some(([x, , wy]) => wy < 0 && Math.abs(x - L.IX / 2) < P.NOTCH_R + RIB_R)) warn('이음선 손가락 홈이 앞벽 누름 리브와 겹침');
  if (L.ribs.length && L.ZS <= 3) info('아랫조각 벽이 낮아(3mm 이하) 배터리 누름 리브를 넣지 않음');
  // 스토퍼
  if (L.stops.length < 3) warn(`배터리 스토퍼가 ${L.stops.length}개뿐 — C6L·PCB 가 배터리 위를 거의 다 덮는다. 스토퍼 지름을 줄이거나 부품을 옮길 것`);
  if (P.STOP_GAP >= P.BAT_GAP) warn(`스토퍼 끝(배터리 위 ${P.STOP_GAP})이 C6L·PCB 밑(배터리 위 ${P.BAT_GAP})보다 낮지 않음 — 배터리가 뜨면 전자부에 먼저 닿는다`);
  if (P.STOP_GAP < 0) warn(`스토퍼가 배터리를 ${(-P.STOP_GAP).toFixed(2)}mm 누름 — 자석이 버티지 못하면 이음선이 뜬다`);
  info(`배터리 스토퍼 ${L.stops.length}개: 윗조각 뚜껑 밑에서 배터리 윗면 ${P.STOP_GAP}mm 위까지 내려온다(C6L·PCB·플러그 자리를 피해 자동 배치)`);
  // 자석·이음
  const colTop = L.IH - L.ZS;
  if (L.ZS < P.MAG_T + 0.2 + 0.5) err(`아랫조각 자석 기둥(${L.ZS.toFixed(1)}mm)이 자석 자리보다 낮음 — 아랫조각 높이를 늘릴 것`);
  if (colTop < P.MAG_T + 0.2 + 1) err('윗조각 자석 기둥이 자석 자리보다 짧음');
  if (P.COL_D < P.MAG_D + 2.4) warn('자석 기둥 벽이 1.2mm 미만 — 자석 자리 주변이 약하다');
  if (P.SEAM_H - P.FLOOR > L.ZS + 0.01) info(`아랫조각 높이는 윗조각 벽이 남도록 ${(L.ZS + P.FLOOR).toFixed(1)}mm 까지 — 그 값으로 맞춤`);
  if (P.LIP_H > 0 && P.WALL / 2 - P.FIT < 0.8) warn(`이음 턱 둘레 윗조각 벽이 ${(P.WALL / 2 - P.FIT).toFixed(1)}mm — 벽 두께를 늘리거나 턱을 없앨 것`);
  if (P.LIP_H === 0) info('이음 턱 없음 — 두 조각이 자석만으로 맞춰진다(옆으로 밀리기 쉽다)');
  info(`두 조각 결합: 자석 Ø${P.MAG_D}×${P.MAG_T} 6쌍(네 귀퉁이 + −X·+X 벽, 극 맞춰 순간접착)${P.LIP_H > 0 ? `, 아랫조각 벽 안쪽 턱 ${P.LIP_H}mm 가 윗조각에 끼워져 위치를 잡는다` : ''}. 손가락 홈(앞)으로 벌린다`);
  info('전원 스위치 없음 — 보조배터리 케이블을 C6L USB-C 에 바로 꽂는다. 끄려면 케이블을 뽑거나 보조배터리를 끈다');
  // SMA 구멍: 밑으로 긴 구멍이 이음선 턱을 건드리지 않는지
  const smaLow = L.sma[0][1] - L.smaDrop - P.SMA_HOLE_D / 2;
  if (smaLow < L.ZS + P.LIP_H + 1) warn(`SMA 긴 구멍 밑끝이 이음선 턱 위 ${(smaLow - L.ZS - P.LIP_H).toFixed(1)}mm — 벽이 약하다(아랫조각 높이를 낮출 것)`);
  info(`윗조각이 한 덩어리라 C6L 은 SMA 를 −X 벽 구멍에 꽂은 채 레고 핀에 끼우며 올린다 — SMA 구멍을 밑으로 ${L.smaDrop}mm 길게 팠다`);
  if (2 * C6L.SMA_DX <= P.ANT_D) err('안테나 자리 두 개가 서로 겹침');
  if (C6L.SMA_LEN - P.SMA_WALL < 4) warn(`SMA 나사가 벽 밖으로 ${(C6L.SMA_LEN - P.SMA_WALL).toFixed(1)}mm 만 나옴(4mm 이상 권장)`);
  if (P.SMA_WALL >= P.WALL) warn('안테나 자리 벽이 벽 두께 이상 — 파기 효과 없음');
  // 버튼·캡(4조각과 같은 검사)
  const kr = L.cap ? L.cap.rr : P.BTN_HOLE_D / 2;
  for (const k of L.keys) for (const s of L.stand)
    if (Math.hypot(k[0] - s[0], k[1] - s[1]) <= kr + P.STANDOFF_D / 2) { err(L.cap ? '버튼 캡 턱 홈이 PCB 기둥과 겹침' : '버튼 구멍이 PCB 기둥과 겹침'); break; }
  if (L.cap) {
    const ks = L.keys;
    if (ks.some((k, i) => i && Math.hypot(k[0] - ks[i - 1][0], k[1] - ks[i - 1][1]) < 2 * L.cap.rr + 0.8)) err('버튼 캡 턱끼리 닿음 — 구멍이나 턱 폭을 줄일 것');
    if (L.cap.r - L.cap.rs < 0.8) err(`버튼 캡 벽이 얇음(${(L.cap.r - L.cap.rs).toFixed(1)}mm) — 구멍을 키우거나 스템 지름 확인`);
    if (P.LID_T - P.CAP_FL_T < 1) err('뚜껑 밑 캡 홈이 너무 깊음 — 구멍 둘레 뚜껑이 1mm 보다 얇다');
  }
  if (P.BTN_CAP === 2) {
    if (P.BTN_HOLE_D < 12) warn(`기성 캡(Ø11) 구멍 Ø${P.BTN_HOLE_D} — Ø12 보다 작으면 캡이 걸려 안 눌릴 수 있음`);
    if (P.CAP_TIP_H - P.CAP_STOP_H - P.LID_T < 0) warn(`기성 캡 끝이 뚜껑 윗면보다 ${(P.LID_T + P.CAP_STOP_H - P.CAP_TIP_H).toFixed(1)}mm 들어감`);
  }
  if (Math.abs(L.oled[0] - L.ubtn[0]) < P.OLED_WX / 2 + L.maskOff + P.UBTN_D / 2 + 0.8) warn('OLED 마스크 경사가 C6L 버튼 구멍에 닿음');
  if (L.PCB_GAP + P.LID_T - 0.8 < P.INS3S_L + 0.5) err('PCB 기둥+뚜껑이 M3 인서트보다 짧음 — 인서트 길이·스위치 높이 확인');
  if (P.STANDOFF_D < P.INS3_HOLE + 2.4) warn('PCB 기둥 벽이 1.2mm 미만');
  if (P.PIN_LEN > C6L.T) warn('레고 핀이 C6L 두께(8mm)보다 김');
  if (P.PIN_TAP) {
    if (P.PIN_D - 1 - P.PIN_TAP < 1.2) err(`레고 핀 끝 탭 구멍 벽이 ${((P.PIN_D - 1 - P.PIN_TAP) / 2).toFixed(2)}mm — 0.6mm 미만`);
    if (L.IH - C6L.T - L.zStop < 2.9) warn(`C6L 밑 ~ 스토퍼 끝 ${(L.IH - C6L.T - L.zStop).toFixed(1)}mm — 볼트 머리·와셔(약 2.9)가 배터리에 닿을 수 있음`);
  }
  info('ST003 모듈: 헤더 핀·POWER LED 가 위로 솟아 뚜껑에 닿는다 — 핀을 빼고 선을 직접 납땜, LED 는 눕힐 것');
  const rim = (r, t) => r > P.WALL && r > t ? r - Math.hypot(r - P.WALL, r - t) : Math.min(P.WALL, t);
  if (rim(L.rT, P.LID_T) < 1.2) warn(`윗면 테두리 R 때문에 윗모서리 벽이 ${rim(L.rT, P.LID_T).toFixed(1)}mm — 1.2 이상 권장`);
  if (rim(L.rB, P.FLOOR) < 1.2) warn(`아랫면 테두리 R 때문에 아랫모서리 벽이 ${rim(L.rB, P.FLOOR).toFixed(1)}mm — 1.2 이상 권장`);
  info('출력: 윗조각은 뒤집어서(뚜껑 윗면이 바닥), 아랫조각은 그대로 — 둘 다 서포트 없이');
  return W;
}

export function model(P) {
  const L = layout(P), warn = check(P, L);
  const { IX, IY, IH, ZS } = L, W = P.WALL, ri = L.ri, cr = P.COL_D / 2, top = IH + P.LID_T;
  const env = { t: 'rslab', p: [-W, -W, -P.FLOOR, IX + W, IY + W, top], R: P.R_OUT, rt: L.rT, rb: L.rB };
  const slab = (z0, z1) => and(env, box(-W - 1, -W - 1, z0, IX + W + 1, IY + W + 1, z1));
  const cav = (z0, z1, d = 0) => rbox(-d, -d, z0, IX + d, IY + d, z1, Math.max(ri + d, 0.3));   // 안쪽 공간을 d 만큼 키운(− 면 줄인) 것
  // 자석 기둥: 원기둥을 벽 쪽(귀퉁이는 두 벽, 옆 자석은 한 벽)으로 밀어 벽과 한 덩어리로, 안쪽 공간보다 0.05 크게 자른다
  const column = ([x, y], z0, z1, corner) => {
    const dx = x < IX / 2 ? -cr : cr, dy = y < IY / 2 ? -cr : cr;
    return and(add(...(corner ? [[0, 0], [dx, 0], [0, dy], [dx, dy]] : [[0, 0], [dx, 0]]).map(([ox, oy]) => vcyl([x + ox, y + oy], z0, z1, cr))), cav(z0 - 1, z1 + 1, 0.05));
  };
  const magnet = (c, up) => vcyl(c, up ? ZS - 1 : ZS - P.MAG_T - 0.2, up ? ZS + P.MAG_T + 0.2 : ZS + 1, P.MAG_D / 2 + 0.1);
  const notch = cyl([IX / 2, -W - 1, ZS], [IX / 2, -0.8, ZS], P.NOTCH_R);
  const cuts = [notch];
  if (L.chg) {   // 앞벽 충전 구멍(이음선에 걸치면 두 조각 모두)
    const { x0, x1, z0, z1, r } = L.chg, y0 = -W - 1, y1 = 0.5;
    cuts.push(r > 0 ? add(box(x0 + r, y0, z0, x1 - r, y1, z1), box(x0, y0, z0 + r, x1, y1, z1 - r),
      ...[[x0 + r, z0 + r], [x1 - r, z0 + r], [x0 + r, z1 - r], [x1 - r, z1 - r]].map(([x, z]) => cyl([x, y0, z], [x, y1, z], r))) : box(x0, y0, z0, x1, y1, z1));
  }
  const lip = P.LIP_H > 0;

  // Bottom: 바닥판 + 벽(ZS) + 자석 기둥 + 누름 리브(위 2mm 는 가늘게 — 배터리를 위에서 넣을 때 걸리지 않게) + 벽 안쪽 절반이 LIP_H 만큼 올라온 턱
  const bottom = sub(add(sub(slab(-P.FLOOR - 1, ZS), cav(0, ZS + 1)),
      ...L.mags.map((c, i) => column(c, -0.5, ZS, i < 4)),
      ...(ZS > 3 ? L.ribs.flatMap(([x, y, wy]) => [vcyl([x, y], -0.5, ZS - 2, RIB_R), cyl([x, y, ZS - 2], [x, y, ZS], RIB_R, RIB_R - P.RIB_PRESS),
        box(x - RIB_R, Math.min(y, wy), -0.5, x + RIB_R, Math.max(y, wy), ZS)]) : []),
      ...(lip ? [sub(cav(ZS - 0.5, ZS + P.LIP_H, W / 2), cav(ZS - 1, ZS + P.LIP_H + 1))] : [])),
    ...L.mags.map(c => magnet(c, false)), ...cuts);

  // Top: 뚜껑 + 벽(ZS ~ 윗면) 한 덩어리. 뚜껑 밑: 자석 기둥, PCB 기둥, 레고 핀, 배터리 스토퍼
  const g = L.PCB_GAP, pin = P.PIN_D / 2;
  const smaSlot = ([sy, sz]) => { const r = P.SMA_HOLE_D / 2, lo = sz - L.smaDrop;
    return add(cyl([-W - 1, sy, sz], [1, sy, sz], r), cyl([-W - 1, sy, lo], [1, sy, lo], r), box(-W - 1, sy - r, lo, 1, sy + r, sz)); };
  const smaRecess = ([sy, sz]) => cyl([-W - 1, sy, sz], [-P.SMA_WALL, sy, sz], P.ANT_D / 2);
  const topPart = sub(add(sub(slab(ZS, top + 1), cav(ZS - 1, IH)),
      ...L.mags.map((c, i) => column(c, ZS, IH + 0.5, i < 4)),
      ...L.pins.flatMap(([x, y]) => [cyl([x, y, IH - P.PIN_LEN + 0.6], [x, y, IH], pin), cyl([x, y, IH - P.PIN_LEN], [x, y, IH - P.PIN_LEN + 0.6], pin - 0.5, pin)]),
      ...L.stand.map(s => vcyl(s, IH - g, IH + 0.5, P.STANDOFF_D / 2)),
      ...L.stops.map(p => vcyl(p, L.zStop, IH + 0.5, P.STOP_D / 2))),
    ...(lip ? [sub(cav(ZS - 1, ZS + P.LIP_H + P.FIT, W / 2 + P.FIT), cav(ZS - 2, ZS + P.LIP_H + 2, -P.FIT))] : []),   // 아랫조각 턱이 들어올 홈
    ...L.mags.map(c => magnet(c, true)),
    ...L.stand.map(s => vcyl(s, IH - g - 1, IH - g + P.INS3S_L + 0.5, P.INS3_HOLE / 2)),
    ...(P.PIN_TAP ? L.pins.map(p => vcyl(p, IH - P.PIN_LEN - 1, top - 1, P.PIN_TAP / 2)) : []),
    box(L.oled[0] - P.OLED_WX / 2, L.oled[1] - P.OLED_WY / 2, IH - 1, L.oled[0] + P.OLED_WX / 2, L.oled[1] + P.OLED_WY / 2, top + 1),
    ...(P.MASK_T < P.LID_T ? [{ t: 'frustum', c: L.oled, z0: IH + P.MASK_T, z1: top + 0.5, w0: [P.OLED_WX, P.OLED_WY],
      off: (top + 0.5 - IH - P.MASK_T) / Math.tan(P.MASK_SLOPE * Math.PI / 180) }] : []),
    vcyl(L.ubtn, IH - 1, top + 1, P.UBTN_D / 2),
    ...L.keys.map(k => vcyl(k, IH - 1, top + 1, P.BTN_HOLE_D / 2)),
    ...(L.cap ? L.keys.map(k => vcyl(k, IH - 1, IH + P.CAP_FL_T, L.cap.rr)) : []),
    ...L.sma.map(smaSlot), ...(P.SMA_WALL < W ? L.sma.map(smaRecess) : []),
    ...cuts);

  const c = L.c6l, p = L.pcb, pz = IH - g - PCB.T;
  const refs = {
    REF_battery: rect(L.bat, 0, P.BAT_T),
    REF_C6L: add(box(c[0], c[1], IH - C6L.T, c[2], c[3], IH), ...L.sma.map(([sy, sz]) => cyl([c[0], sy, sz], [c[0] - C6L.SMA_LEN, sy, sz], 3.2))),
    REF_buttonPCB: add(rect(p, pz, pz + PCB.T),
      ...L.keysAll.map(([x, y]) => box(x - 6, y - 6, pz + PCB.T, x + 6, y + 6, pz + PCB.T + 3.5)),
      ...L.keysAll.map(k => vcyl(k, pz + PCB.T, pz + PCB.T + L.swTop, P.BTN_CAP === 2 ? 5.5 : P.STEM_D / 2))),
  };
  const fa = P.ANT_FOLD * Math.PI / 180, dir = [-Math.cos(fa), 0, Math.sin(fa)], HUB = 12;
  const ant = ([sy, sz], len) => { const h0 = [-P.SMA_WALL, sy, sz], h1 = [-P.SMA_WALL - HUB, sy, sz];
    return add(cyl(h0, h1, P.ANT_D / 2 - 0.3), cyl(h1, h1.map((v, i) => v + dir[i] * (len - HUB)), 3.5, 2.5)); };
  refs.REF_antLoRa = ant(L.sma[0], P.ANT_LORA_L);
  refs.REF_antWiFi = ant(L.sma[1], P.ANT_WIFI_L);
  const bodies = { Top: topPart, Bottom: bottom };
  if (L.cap) { const { r, rf, rs } = L.cap;
    bodies.Keys = add(...L.keys.map(k => sub(add(vcyl(k, IH, IH + P.CAP_FL_T, rf), vcyl(k, IH, top + P.CAP_PROUD, r)), vcyl(k, IH - 1, top + P.CAP_PROUD - P.CAP_TOP_T, rs)))); }
  return { L, warn, bodies, refs };
}

export const caseJson = P => { const m = model(P); return { version: 2, design: '2piece', params: P, layout: m.L, bodies: m.bodies, refs: m.refs }; };
