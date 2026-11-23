// 2조각 설계안 진입점(index2.html) — app.js(4조각)를 바탕으로 2조각에 맞춰 줄인 것. 4조각 화면·저장값은 건드리지 않는다.
import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { DEFS, defaults, model, layout, caseJson, C6L, PCB } from './core2.js';
import { initCsg, meshOf, stl } from './csg.js';

const KEY = 'c6lcase2.params.v1', KEY4 = 'c6lcase.params.v2';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const n1 = v => (+v).toFixed(1).replace(/\.0$/, '');
const banner = (msg, ok = false) => { $('banner').textContent = msg || ''; $('banner').hidden = !msg; $('banner').classList.toggle('ok', ok); };
const DEF = Object.fromEntries(DEFS.map(d => [d[1], d]));
const clamp = (k, v) => Math.min(DEF[k][4], Math.max(DEF[k][3], v));

// 처음 열면 4조각에서 쓰던 값(배터리·C6L·PCB 위치 등)을 이어받는다. 뜻이 달라진 SEAM_H(아랫조각 높이)와 C6L_Y(플러그 자리) 는 새 기본값
function loadParams() {
  const P = defaults();
  const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const own = read(KEY), src = own ?? Object.fromEntries(Object.entries(read(KEY4) ?? {}).filter(([k]) => !['SEAM_H', 'C6L_Y'].includes(k)));
  for (const k in P) if (Number.isFinite(src?.[k])) P[k] = clamp(k, src[k]);
  return P;
}
let P = loadParams(), cur = null;
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch {} };
const LOCK_KEY = 'c6lcase2.lock';
let locked = (() => { try { return localStorage.getItem(LOCK_KEY) === '1'; } catch { return false; } })();
function applyLock() {
  for (const el of document.querySelectorAll('#controls input:not(#q), #controls select, #controls .ctr, #btn-reset')) el.disabled = locked;
  $('side').classList.toggle('locked', locked);
  $('btn-lock').setAttribute('aria-pressed', locked);
  $('btn-lock').textContent = locked ? '잠김 — 풀기' : '잠금';
}

// ---- 사이드바 ----
const CENTER = { C6L_Y: 'y', PCB_CX: 'x', PCB_CY: 'y', MAG_SY: 'y' };
const cap = P => P.BTN_CAP === 1, ocap = P => P.BTN_CAP === 2;
const USE = { BTN_PROUD: P => P.BTN_CAP === 0, SW_H: P => !ocap(P), CAP_STOP_H: ocap, CAP_TIP_H: ocap, CAP_PROUD: cap, CAP_TOP_T: cap, CAP_FL_T: cap, CAP_FL_W: cap, CAP_CLR: cap, STEM_D: cap,
  FIT: P => P.LIP_H > 0, ...Object.fromEntries(['CHG_H', 'CHG_R', 'CHG_X', 'CHG_DZ'].map(k => [k, P => P.CHG_W > 0])) };
const UI_KEY = 'c6lcase2.ui.closed';
const closed = (() => { try { return new Set(JSON.parse(localStorage.getItem(UI_KEY)) ?? []); } catch { return new Set(); } })();
const base = defaults();   // 기본값과 다른 항목을 색으로 표시
function refreshSide() {
  const q = $('q').value.trim().toLowerCase();
  for (const det of $('controls').querySelectorAll('details')) {
    let shown = 0, changed = 0;
    for (const row of det.querySelectorAll('[data-row]')) {
      const k = row.dataset.row, use = USE[k]?.(P) ?? true;
      row.hidden = q ? !`${DEF[k][2]} ${k}`.toLowerCase().includes(q) : !use;
      row.classList.toggle('off', !use);
      const mod = P[k] !== base[k];
      row.classList.toggle('mod', mod);
      shown += !row.hidden; changed += use && mod;
    }
    det.hidden = !shown;
    det.querySelector('.chg').textContent = changed ? `${changed}개 기본값과 다름` : '';
    det.open = !!q || !closed.has(det.dataset.g);
  }
}
function buildControls() {
  let h = '<div class="search"><input type="search" id="q" placeholder="항목 찾기 (예: 자석, 스토퍼, R)" aria-label="항목 찾기"></div>';
  for (const g of [...new Set(DEFS.map(d => d[0]))]) {
    h += `<details data-g="${esc(g)}"><summary>${esc(g)} <span class="chg"></span></summary>`;
    for (const [, key, label, min, max, step, unit, , opts] of DEFS.filter(d => d[0] === g))
      if (opts) h += `<div class="sel-row" data-row="${key}"><label for="n-${key}">${esc(label)}</label><select id="n-${key}" data-key="${key}">${opts.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('')}</select></div>`;
      else h += `<div class="row" data-row="${key}"><label for="n-${key}">${esc(label)} <span style="color:var(--mute)">${esc(unit)}</span>${CENTER[key] ? `<button type="button" class="ctr" data-center="${key}">${CENTER[key].toUpperCase()} 가운데</button>` : ''}</label>`
        + `<input type="range" data-key="${key}" min="${min}" max="${max}" step="${step}" aria-label="${esc(label)}">`
        + `<input type="number" id="n-${key}" data-key="${key}" min="${min}" max="${max}" step="${step}"></div>`;
    h += '</details>';
  }
  $('controls').innerHTML = h;
  $('controls').addEventListener('toggle', e => {
    if ($('q').value.trim() || !e.target.dataset?.g) return;
    closed[e.target.open ? 'delete' : 'add'](e.target.dataset.g);
    try { localStorage.setItem(UI_KEY, JSON.stringify([...closed])); } catch {}
  }, true);
  $('q').addEventListener('keydown', e => { if (e.key === 'Escape') { e.target.value = ''; refreshSide(); } });
  $('controls').addEventListener('click', e => {
    const k = e.target.dataset?.center;
    if (!k) return;
    const L = layout(P);
    P[k] = clamp(k, CENTER[k] === 'x' ? L.IX / 2 : L.IY / 2);
    syncControls([k]); persist(); schedule();
  });
  $('controls').addEventListener('input', e => {
    if (e.target.id === 'q') return refreshSide();
    const k = e.target.dataset.key, v = parseFloat(e.target.value);
    if (!k || !Number.isFinite(v)) return;
    P[k] = v;
    for (const el of $('controls').querySelectorAll(`[data-key="${k}"]`)) if (el !== e.target) el.value = v;
    persist(); schedule(); refreshSide();
  });
}
const syncControls = (keys = Object.keys(P)) => { for (const k of keys) for (const el of $('controls').querySelectorAll(`[data-key="${k}"]`)) el.value = P[k]; refreshSide(); };

// ---- 3D ---- 분해: 윗조각과 거기 매달린 부품(C6L·PCB·안테나·캡)이 위로, 배터리는 아랫조각에 남는다
const LIFT = { Top: 1, Keys: 1, REF_C6L: 1, REF_buttonPCB: 1, REF_antLoRa: 1, REF_antWiFi: 1 };
function createView(el) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0xf4f2ee);
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 1, 5000);
  camera.up.set(0, 0, 1);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8378, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-80, -120, 200); scene.add(key);
  const controls = new OrbitControls(camera, renderer.domElement);
  const paint = () => renderer.render(scene, camera);
  controls.addEventListener('change', paint);
  const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const ghost = color => new THREE.MeshStandardMaterial({ color, transparent: true, opacity: .5, depthWrite: false });
  const mats = {
    Top: new THREE.MeshStandardMaterial({ color: css('--lid'), roughness: .6 }),
    Bottom: new THREE.MeshStandardMaterial({ color: css('--lidb'), roughness: .6 }),
    Keys: new THREE.MeshStandardMaterial({ color: css('--sel'), roughness: .5 }),
    REF_battery: ghost(0x8a8378), REF_C6L: ghost(0x3d4652), REF_buttonPCB: ghost(0x2e7d4f), REF_antLoRa: ghost(0x2f7fd0), REF_antWiFi: ghost(0xc0392b),
  };
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x333333, transparent: true, opacity: .45 });
  const groups = {};
  let fitted = false;
  const resize = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); paint(); };
  new ResizeObserver(resize).observe(el);
  return {
    set(name, mesh) {
      if (groups[name]) { scene.remove(groups[name]); groups[name].traverse(o => o.geometry?.dispose()); }
      let geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(mesh.pos, 3));
      geo.setIndex(new THREE.BufferAttribute(mesh.idx, 1));
      const g = new THREE.Group();
      if (!name.startsWith('REF')) g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), edgeMat));
      geo = geo.toNonIndexed(); geo.computeVertexNormals();
      g.add(new THREE.Mesh(geo, mats[name]));
      groups[name] = g; scene.add(g);
    },
    prune(keep) { for (const n of Object.keys(groups)) if (!keep.includes(n)) { scene.remove(groups[n]); groups[n].traverse(o => o.geometry?.dispose()); delete groups[n]; } },
    show(on, lift) {
      for (const [n, g] of Object.entries(groups)) { g.visible = on(n); g.position.z = (LIFT[n] ?? 0) * lift; }
      paint();
    },
    fit(L) {
      if (fitted) return; fitted = true;
      const [ox, oy, oz] = L.outer, c = new THREE.Vector3(L.IX / 2, L.IY / 2, oz / 2 - 3), d = Math.max(ox, oy) * 1.7;
      controls.target.copy(c); camera.position.set(c.x - d * .55, c.y - d * .95, c.z + d * .8); controls.update();
    },
  };
}
let v3;
const layerOn = n => n.startsWith('REF') ? $('ly-ref').checked : $('ly-' + n.toLowerCase()).checked;
const show3d = () => { $('lift-n').textContent = $('lift').value; v3?.show(layerOn, +$('lift').value); };

// ---- 2D ----
function rr(x0, y0, x1, y1, r, fy) {
  return `M${x0 + r},${fy(y0)} H${x1 - r} A${r},${r} 0 0 0 ${x1},${fy(y0 + r)} V${fy(y1 - r)} A${r},${r} 0 0 0 ${x1 - r},${fy(y1)} H${x0 + r} A${r},${r} 0 0 0 ${x0},${fy(y1 - r)} V${fy(y0 + r)} A${r},${r} 0 0 0 ${x0 + r},${fy(y0)} Z`;
}
function topSvg(L) {
  const W = P.WALL, [ox, oy] = L.outer, pad = 12, fy = y => L.IY + W - y;
  const rect = (r, cls, extra = '') => `<rect class="${cls}" x="${r[0]}" y="${fy(r[3])}" width="${r[2] - r[0]}" height="${r[3] - r[1]}" ${extra}/>`;
  const circ = (c, d, cls) => `<circle class="${cls}" cx="${c[0]}" cy="${fy(c[1])}" r="${d / 2}"/>`;
  const lbl = (x, y, t) => `<text class="lbl" x="${x}" y="${fy(y) + 1}">${esc(t)}</text>`;
  const c = L.c6l;
  let s = `<svg viewBox="${-W - pad} ${-pad} ${ox + 2 * pad} ${oy + 2 * pad + 8}" role="img" aria-label="평면도">`;
  s += `<path class="wall" d="${rr(-W, -W, L.IX + W, L.IY + W, P.R_OUT, fy)} ${rr(0, 0, L.IX, L.IY, L.ri, fy)}"/>`;
  s += rect(L.bat, 'part bat') + lbl((L.bat[0] + L.bat[2]) / 2, L.bat[1] + 3, '배터리(아랫조각)');
  for (const m of L.cols) s += circ(m, P.COL_D, 'boss') + circ(m, P.MAG_D, 'mag');
  s += `<g data-drag="mag">${L.side.map(m => circ(m, P.COL_D, 'boss') + circ(m, P.MAG_D, 'mag')).join('')}${lbl(L.side[1][0] - 9, L.side[1][1] - 1, '옆 자석')}</g>`;
  for (const [x, y] of L.ribs) s += circ([x, y], 3, 'boss');
  for (const p of L.stops) s += circ(p, P.STOP_D, 'boss stop');
  if (L.stops.length) s += lbl(L.stops[0][0], L.stops[0][1] - P.STOP_D / 2 - 3, '스토퍼');
  s += rect(L.plug, 'zone') + lbl(L.c6lUsb[0], L.plug[3] + 1, '배터리 케이블 플러그');
  s += `<g data-drag="c6l">${rect([c[2], c[1], L.c6lZone[2], c[3]], 'zone')}${rect(c, 'part c6l', 'rx="3"')}`
    + L.sma.map(([sy]) => rect([c[0] - C6L.SMA_LEN, sy - 3.2, c[0], sy + 3.2], 'part c6l')).join('')
    + lbl((c[0] + c[2]) / 2 + 8, c[3] - 3, 'C6L') + '</g>';
  s += `<g data-drag="pcb">${rect(L.pcb, 'part pcb')}${L.keysAll.map(k => rect([k[0] - 6, k[1] - 6, k[0] + 6, k[1] + 6], 'part sw')).join('')}`
    + L.stand.map(st => circ(st, P.STANDOFF_D, 'boss')).join('') + circ(L.pcbHdr, 2.4, 'mag') + lbl((L.pcb[0] + L.pcb[2]) / 2, (L.pcb[1] + L.pcb[3]) / 2 - 1, '버튼 PCB') + '</g>';
  const [mx, my] = L.oled, wx = P.OLED_WX / 2, wy = P.OLED_WY / 2, o = L.maskOff;
  s += rect([mx - wx - o, my - wy - o, mx + wx + o, my + wy + o], 'zone') + rect([mx - wx, my - wy, mx + wx, my + wy], 'cut');
  s += circ(L.ubtn, P.UBTN_D, 'cut');
  for (const k of L.keys) s += circ(k, P.BTN_HOLE_D, 'cut');
  for (const p of L.pins) s += circ(p, P.PIN_D, 'cut') + (P.PIN_TAP ? circ(p, P.PIN_TAP, 'mag') : '');
  for (const [sy] of L.sma) s += rect([-W, sy - P.ANT_D / 2, -P.SMA_WALL, sy + P.ANT_D / 2], 'cut');
  s += rect([L.IX / 2 - P.NOTCH_R, -W - 0.3, L.IX / 2 + P.NOTCH_R, -0.8], 'cut') + lbl(L.IX / 2, -W - 4, '손가락 홈(이음선)');
  if (L.chg) s += rect([L.chg.x0, -W - 0.3, L.chg.x1, 0], 'cut') + lbl((L.chg.x0 + L.chg.x1) / 2, -W - 4, '충전 구멍');
  s += lbl(mx, my + wy + o + 1.5, 'OLED') + lbl(-W - 5, L.sma[1][0] + 6, '안테나');
  s += `<g class="dim"><line x1="${-W}" y1="${fy(-10)}" x2="${L.IX + W}" y2="${fy(-10)}"/><text x="${L.IX / 2}" y="${fy(-10) + 4.5}" style="font-size:3.6px">${n1(ox)} mm</text></g>`;
  return s + '</svg>';
}
function secSvg(L) {
  const W = P.WALL, [ox, , oz] = L.outer, pad = 10, { IX, IH, ZS } = L, top = IH + P.LID_T, fz = z => top - z, lip = P.LIP_H;
  const rect = (x0, z0, x1, z1, cls) => `<rect class="${cls}" x="${x0}" y="${fz(z1)}" width="${x1 - x0}" height="${z1 - z0}"/>`;
  let s = `<svg viewBox="${-W - pad - 6} ${-pad} ${ox + 2 * pad + 6} ${oz + 2 * pad}" role="img" aria-label="단면도">`;
  // 아랫조각(바닥판 + 벽 + 턱) / 윗조각(벽 + 뚜껑)
  s += rect(-W, -P.FLOOR, IX + W, 0, 'cover');
  for (const [a, b] of [[-W, 0], [IX, IX + W]]) {
    const inner = a < 0 ? [-W / 2, 0] : [IX, IX + W / 2], outer = a < 0 ? [-W, -W / 2] : [IX + W / 2, IX + W];
    s += rect(a, 0, b, ZS, 'cover') + (lip ? rect(inner[0], ZS, inner[1], ZS + lip, 'cover') + rect(outer[0], ZS, outer[1], ZS + lip, 'lidp') : '')
      + rect(a, ZS + lip, b, IH, 'lidp');
  }
  const [mx] = L.oled, wx = P.OLED_WX / 2, o = L.maskOff;
  s += `<path class="lidp" d="M${-W},${fz(IH)} H${mx - wx} V${fz(IH + P.MASK_T)} L${mx - wx - o},${fz(top)} H${-W} Z M${mx + wx},${fz(IH)} H${IX + W} V${fz(top)} H${mx + wx + o} L${mx + wx},${fz(IH + P.MASK_T)} Z"/>`;
  const hc = P.COL_D / 2;
  for (const [x] of [L.cols[0], L.cols[1]]) s += rect(x - hc, 0, x + hc, ZS, 'cover') + rect(x - hc, ZS, x + hc, IH, 'lidp') + rect(x - P.MAG_D / 2, ZS - P.MAG_T, x + P.MAG_D / 2, ZS + P.MAG_T, 'mag');
  s += rect(L.bat[0], 0, L.bat[2], P.BAT_T, 'part bat');
  for (const [x] of L.stops) s += rect(x - P.STOP_D / 2, L.zStop, x + P.STOP_D / 2, IH, 'lidp');
  const c = L.c6l, p = L.pcb, pz = IH - L.PCB_GAP - PCB.T;
  s += rect(c[0], IH - C6L.T, c[2], IH, 'part c6l') + rect(c[0] - C6L.SMA_LEN, L.sma[0][1] - 3.2, c[0], L.sma[0][1] + 3.2, 'part c6l');
  s += rect(p[0], pz, p[2], pz + PCB.T, 'part pcb');
  for (const [x] of L.keysAll) s += rect(x - 6, pz + PCB.T, x + 6, pz + PCB.T + 3.5, 'part sw') + (P.BTN_CAP === 2 ? rect(x - 5.5, pz + PCB.T, x + 5.5, pz + PCB.T + L.swTop, 'cap') : rect(x - P.STEM_D / 2, pz + PCB.T, x + P.STEM_D / 2, pz + PCB.T + P.SW_H, 'part sw'));
  if (L.cap) for (const [x] of L.keys) s += rect(x - L.cap.rf, IH, x + L.cap.rf, IH + P.CAP_FL_T, 'cap') + rect(x - L.cap.r, IH, x + L.cap.r, top + P.CAP_PROUD, 'cap');
  for (const [x] of L.stand) s += rect(x - P.STANDOFF_D / 2, IH - L.PCB_GAP, x + P.STANDOFF_D / 2, IH, 'boss');
  s += `<g class="dim"><line x1="${-W - 5}" y1="${fz(-P.FLOOR)}" x2="${-W - 5}" y2="${fz(top)}"/><text x="${-W - 7}" y="${fz(oz / 2 - P.FLOOR)}" style="font-size:3.6px" transform="rotate(-90 ${-W - 7} ${fz(oz / 2 - P.FLOOR)})">${n1(oz)} mm</text></g>`;
  return s + '</svg>';
}

function tables(m, meshes) {
  const L = m.L, row = (...v) => `<tr>${v.map((x, i) => `<td${i ? ' class="n"' : ''}>${x}</td>`).join('')}</tr>`;
  const vol = n => meshes ? (meshes[n].volume / 1000).toFixed(1) : '…';
  $('t-summary').innerHTML = '<table>'
    + row('바깥 (가로×깊이×높이)', L.outer.map(n1).join(' × ') + ' mm')
    + row('아랫조각 높이 (바깥) / 윗조각 높이', `${n1(L.ZS + P.FLOOR)} / ${n1(L.IH + P.LID_T - L.ZS)} mm`)
    + row('안쪽 높이 (바닥판 ~ 뚜껑 밑)', n1(L.IH) + ' mm')
    + row('배터리 윗면 ~ C6L·PCB 밑 / 스토퍼 끝', `${n1(P.BAT_GAP)} / ${n1(P.STOP_GAP)} mm`)
    + row('뚜껑 밑 ~ PCB 윗면', n1(L.PCB_GAP) + ' mm')
    + row('배터리 스토퍼', `${L.stops.length}개 · Ø${n1(P.STOP_D)}`)
    + row('출력 부피 윗조각 / 아랫조각', `${vol('Top')} / ${vol('Bottom')} cm³`)
    + (L.cap ? row('버튼 캡', `${L.keys.length}개 · 머리 Ø${n1(2 * L.cap.r)} · 턱 Ø${n1(2 * L.cap.rf)}`) : '')
    + '</table>';
  const ins = (d, l, hole) => `M${d} 열삽입 인서트 L${n1(l)} <small>(구멍 Ø${n1(hole)})</small>`;
  $('t-parts').innerHTML = '<table><tr><th>자리</th><th>부품</th><th class="n">수량</th></tr>'
    + row('윗조각 ↔ 아랫조각 (네 귀퉁이 + −X·+X 벽)', `네오디뮴 자석 Ø${n1(P.MAG_D)}×${n1(P.MAG_T)} <small>(조각마다 6, 극 맞춰 순간접착)</small>`, 12)
    + row('버튼 PCB ↔ 뚜껑 기둥', `${ins(3, P.INS3S_L, P.INS3_HOLE)} + M3×${L.bolts.pcb} 볼트`, 4)
    + (P.PIN_TAP ? row('C6L ↔ 뚜껑 레고 핀(밑에서 레고 구멍으로)', `${P.PIN_TAP >= 2.4 ? 'M3' : P.PIN_TAP >= 2 ? 'M2.5' : 'M2'}×${L.bolts.c6l} 볼트 + 와셔 <small>(핀 탭 구멍 Ø${n1(P.PIN_TAP)}에 셀프탭)</small>`, 2)
      : row('C6L ↔ 뚜껑', '레고 핀(뚜껑에 일체) — 볼트 없음', 2))
    + row('보조배터리 → C6L', '짧은 USB-C 케이블 <small>(C6L 쪽 ㄱ자 플러그 권장)</small>', 1)
    + '</table>';
  $('t-warn').innerHTML = m.warn.length ? `<table><tr><th>수준</th><th>내용</th></tr>${m.warn.map(([lv, t]) => `<tr class="w-${lv}"><td class="lv ${lv}">${lv}</td><td>${esc(t)}</td></tr>`).join('')}</table>`
    : '<div class="empty lv ok">문제 없음</div>';
}

// ---- 재계산: 2D·표는 바로, 3D(manifold)는 입력이 멈춘 뒤 ----
let timer = 0, ready = false;
function draw2d() {
  const m = model(P);
  $('v-top').innerHTML = topSvg(m.L);
  $('btn-stl-Keys').hidden = !m.L.cap;
  $('v-sec').innerHTML = secSvg(m.L);
  tables(m, cur?.meshes);
  return m;
}
const schedule = () => { draw2d(); clearTimeout(timer); timer = setTimeout(rebuild, 150); };
function rebuild() {
  const m = model(P);
  let meshes = null;
  if (ready) {
    const t0 = performance.now();
    try {
      meshes = {};
      const all = [...Object.entries(m.bodies), ...Object.entries(m.refs)];
      for (const [n, node] of all) { meshes[n] = meshOf(node); v3.set(n, meshes[n]); }
      v3.prune(all.map(([n]) => n));
      v3.fit(m.L); show3d();
      $('status').textContent = `계산 ${Math.round(performance.now() - t0)} ms`;
      banner('');
    } catch (e) { banner('형상 계산 실패: ' + e.message); meshes = null; }
  }
  cur = { m, meshes };
  draw2d();
}

// ---- 평면도 드래그 (C6L 은 Y 만, 옆 자석은 Y 만) ----
const DRAG = { c6l: [null, 'C6L_Y'], pcb: ['PCB_CX', 'PCB_CY'], mag: [null, 'MAG_SY'] };
let drag = null;
const svgPt = e => { const svg = $('v-top').querySelector('svg'), pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [pt.x, -pt.y]; };
$('v-top').addEventListener('pointerdown', e => {
  const g = e.target.closest('[data-drag]');
  if (!g || locked) return;
  const [kx, ky] = DRAG[g.dataset.drag];
  drag = { kx, ky, p0: svgPt(e), v0: [P[kx], P[ky]] };
  $('v-top').setPointerCapture(e.pointerId);
  e.preventDefault();
});
$('v-top').addEventListener('pointermove', e => {
  if (!drag) return;
  const [x, y] = svgPt(e), snap = v => Math.round(v * 2) / 2;
  if (drag.kx) P[drag.kx] = clamp(drag.kx, snap(drag.v0[0] + x - drag.p0[0]));
  P[drag.ky] = clamp(drag.ky, snap(drag.v0[1] + y - drag.p0[1]));
  syncControls([drag.kx, drag.ky].filter(Boolean));
  schedule();
});
const endDrag = () => { if (drag) { drag = null; persist(); } };
$('v-top').addEventListener('pointerup', endDrag);
$('v-top').addEventListener('pointercancel', endDrag);

function download(name, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('btn-reset').onclick = () => { if (locked) return; P = defaults(); persist(); syncControls(); rebuild(); };
$('btn-lock').onclick = () => { locked = !locked; try { localStorage.setItem(LOCK_KEY, locked ? '1' : '0'); } catch {} applyLock(); };
$('btn-json').onclick = () => download('c6l-case-2p.json', JSON.stringify(caseJson(P), null, 1), 'application/json');
for (const n of ['Top', 'Bottom', 'Keys'])     // 윗조각은 X축 180°(뚜껑 윗면이 바닥), 아랫조각은 그대로
  $('btn-stl-' + n).onclick = () => cur?.meshes?.[n] && download(`c6l_case2_${n.toLowerCase()}.stl`, stl(cur.meshes[n], n === 'Top' ? (x, y, z) => [x, -y, -z] : undefined), 'model/stl');
for (const id of ['ly-top', 'ly-bottom', 'ly-keys', 'ly-ref', 'lift']) $(id).addEventListener('input', show3d);

buildControls(); syncControls(); applyLock();
$('status').textContent = '형상 엔진 불러오는 중…';
draw2d();
try {
  v3 = createView($('v-3d'));
  await initCsg();
  ready = true;
  rebuild();
} catch (e) { banner('3D 를 시작하지 못했습니다: ' + e.message); }
