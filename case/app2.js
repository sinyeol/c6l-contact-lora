// 2조각 설계안 진입점(index2.html, 18650 설계 index3.html <body data-pwr="1">, 리튬폴리머 설계 index4.html data-pwr="2" 도) — app.js(4조각)를 바탕으로 2조각에 맞춰 줄인 것. 4조각 화면·저장값은 건드리지 않는다.
import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { DEFS, defaults as defaults0, model, layout, caseJson, C6L, PCB, USBC } from './core2.js';
const SLD_T = 0.45;   // 스위치 고정판 두께(core.js SLD_PLATE_T, 단면 그림용)
import { initCsg, meshOf, stl } from './csg.js';

// 18650 설계(index3.html): 같은 2조각 코드에 P.PWR = 1 — 값은 따로 저장하고, 처음 열면 2조각 값(C6L·PCB·스위치 위치 등)을 이어받는다
const PWR = +(document.body.dataset.pwr ?? 0), defaults = () => defaults0(PWR), VERT = PWR === 2;   // 리튬폴리머: 평면도를 세로로(안테나 위)
const NAME = ['2p', '18650', 'lipo'][PWR], KEY2 = 'c6lcase2.params.v1', KEY = PWR ? `c6lcase${NAME}.params.v1` : KEY2, KEY4 = 'c6lcase.params.v2';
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
  const own = read(KEY) ?? (PWR === 1 ? read(KEY2) : PWR ? {} : null), src = own ?? Object.fromEntries(Object.entries(read(KEY4) ?? {}).filter(([k]) => !['SEAM_H', 'C6L_Y'].includes(k)));
  for (const k in P) if (k !== 'PWR' && Number.isFinite(src?.[k])) P[k] = clamp(k, src[k]);
  return P;
}
let P = loadParams(), cur = null;
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch {} };
const LOCK_KEY = PWR ? `c6lcase${NAME}.lock` : 'c6lcase2.lock';
let locked = (() => { try { return localStorage.getItem(LOCK_KEY) === '1'; } catch { return false; } })();
function applyLock() {
  for (const el of document.querySelectorAll('#controls input:not(#q), #controls select, #controls .ctr, #btn-reset, #btn-load')) el.disabled = locked;
  $('side').classList.toggle('locked', locked);
  $('btn-lock').setAttribute('aria-pressed', locked);
  $('btn-lock').textContent = locked ? '잠김 — 풀기' : '잠금';
}

// ---- 사이드바 ----
const CENTER = { HOLD_X: 'x', HOLD_Y: 'y', C6L_Y: 'y', PCB_CX: 'x', PCB_CY: 'y', USBW_CX: 'x', USBW_CY: 'y', SLD_X: 'x', SLD_Y: 'y' };
const cap = P => P.BTN_CAP === 1, ocap = P => P.BTN_CAP === 2;
const USE = { BTN_PROUD: P => P.BTN_CAP === 0, SW_H: P => !ocap(P), CAP_STOP_H: ocap, CAP_TIP_H: ocap, CAP_PROUD: cap, CAP_TOP_T: cap, CAP_FL_T: cap, CAP_FL_W: cap, CAP_CLR: cap, STEM_D: cap,
  FIT: P => P.LIP_H > 0,
  ...Object.fromEntries(['USBW_CX', 'USBW_CY', 'USBW_DIR', 'USBC_PLUG', 'USBW_T', 'USBC_SLOT_W', 'USBC_SLOT_T', 'USBM_PITCH'].map(k => [k, P => P.USB_MODE === 3 && !P.PWR])),
  // 18650 설계: 보조배터리·USB-C 단자·직접 스토퍼 항목을 숨기고 홀더 항목만 / 2조각: 홀더 항목을 숨긴다
  ...Object.fromEntries(DEFS.filter(d => d[0] === '바닥 배터리').map(d => [d[1], P => !!P.PWR])), ...Object.fromEntries(DEFS.filter(d => d[0] === '택트 PCB').map(d => [d[1], P => P.PWR === 2])),
  MID_KEY: P => P.PWR !== 2 || P.TP_N === 3, ...Object.fromEntries(['EXT_WALL', 'EXT_A', 'EXT_Z', 'EXT_W', 'EXT_H', 'EXT_R', 'EXT_HP', 'EXT_FW', 'EXT_FH', 'EXT_FT', 'EXT_REC'].map(k => [k, P => !!P.EXT_ON])), SEAM_H: P => !P.SEAM_MODE, STOP_D: P => P.STOP_USE !== 2, STOP_GAP: P => P.STOP_USE !== 2,
  ...Object.fromEntries(['COL_D', 'MAG_D', 'MAG_T', 'MAG_SIDE'].map(k => [k, P => !P.JOIN])), ...Object.fromEntries(['SNAP_H', 'SNAP_W', 'SNAP_HOOK', 'SNAP_MODE'].map(k => [k, P => !!P.JOIN])), SNAP_N: P => P.JOIN && !P.SNAP_MODE, SNAP_CNT: P => P.JOIN && P.SNAP_MODE,
  ...Object.fromEntries(DEFS.filter(d => /^J\d+_[XY]$/.test(d[1])).map(d => [d[1], P => P.JOIN && P.SNAP_MODE && parseInt(d[1].slice(1)) <= P.SNAP_CNT])),
  ...Object.fromEntries(['BAT_L', 'BAT_W', 'BAT_T', 'CABLE_BAY', 'EXTRA_Y', 'RIB_PRESS', 'CHG_W', 'USB_MODE'].map(k => [k, P => !P.PWR])), STOP_MODE: P => !P.PWR && P.STOP_USE !== 2,
  ...Object.fromEntries(['SLD_W', 'SLD_X', 'SLD_Y', 'SLD_ROT', 'SLD_HOLE_P', 'SLD_BL', 'SLD_BW', 'SLD_KNOB'].map(k => [k, P => P.SLD_L > 0])),
  INS2_HOLE: P => (P.USB_MODE === 3 && !P.PWR) || P.SLD_L > 0, INS2_L: P => (P.USB_MODE === 3 && !P.PWR) || P.SLD_L > 0, ...Object.fromEntries(['MAG1_X', 'MAG1_Y', 'MAG2_X', 'MAG2_Y'].map(k => [k, P => P.MAG_SIDE > 0 && !P.JOIN])), STOP_N: P => P.STOP_MODE === 1 && !P.PWR && P.STOP_USE !== 2,
  ...Object.fromEntries(DEFS.filter(d => /^S\d+_[XY]$/.test(d[1])).map(d => [d[1], P => P.STOP_MODE === 1 && !P.PWR && P.STOP_USE !== 2 && parseInt(d[1].slice(1)) <= P.STOP_N])), ...Object.fromEntries(['CHG_H', 'CHG_R', 'CHG_X', 'CHG_DZ'].map(k => [k, P => P.CHG_W > 0 && !P.PWR])) };
const UI_KEY = PWR ? `c6lcase${NAME}.ui.closed` : 'c6lcase2.ui.closed';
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
    if (k === 'STOP_MODE' && v === 1) seedStops();
    if (k === 'SNAP_MODE' && v === 1) seedSnaps();
    for (const el of $('controls').querySelectorAll(`[data-key="${k}"]`)) if (el !== e.target) el.value = v;
    persist(); schedule(); refreshSide();
  });
}
// 자동 → 직접으로 바꾸면 지금 자동 배치를 그대로 옮겨 와서 거기서부터 고친다
function seedStops() {
  const st = layout({ ...P, STOP_MODE: 0 }).stops.slice(0, DEF.STOP_N[4]), r1 = v => Math.round(v * 10) / 10;
  if (!st.length) return;
  P.STOP_N = st.length;
  st.forEach(([x, y], i) => { P[`S${i + 1}_X`] = r1(x); P[`S${i + 1}_Y`] = r1(y); });
  syncControls();
}
// 걸쇠도 자동 → 직접이면 지금 자동 자리를 옮겨 온다(평면도에서 자동 걸쇠를 끌어도 이렇게 바뀐다)
function seedSnaps() {
  const sn = layout({ ...P, SNAP_MODE: 0 }).snaps.slice(0, DEF.SNAP_CNT[4]);
  P.SNAP_MODE = 1;
  if (sn.length) { P.SNAP_CNT = sn.length; sn.forEach((q, i) => { [P[`J${i + 1}_X`], P[`J${i + 1}_Y`]] = q.pt; }); }
  syncControls(); persist();
}
const syncControls = (keys = Object.keys(P)) => { for (const k of keys) for (const el of $('controls').querySelectorAll(`[data-key="${k}"]`)) el.value = P[k]; refreshSide(); };

// ---- 3D ---- 분해: 윗조각과 거기 매달린 부품(C6L·PCB·안테나·캡)이 위로, 배터리는 아랫조각에 남는다
const LIFT = { Top: 1, Keys: 1, REF_C6L: 1, REF_buttonPCB: 1, REF_antLoRa: 1, REF_antWiFi: 1, REF_usbc: 1, REF_switch: 1, Mount: 1 };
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
    Mount: new THREE.MeshStandardMaterial({ color: css('--sel'), roughness: .5 }),
    REF_battery: ghost(0x8a8378), REF_C6L: ghost(0x3d4652), REF_buttonPCB: ghost(0x2e7d4f), REF_antLoRa: ghost(0x2f7fd0), REF_antWiFi: ghost(0xc0392b), REF_usbc: ghost(0x9a9a9a), REF_switch: ghost(0x9a9a9a), REF_ext: ghost(0x9a9a9a),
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
  const lbl = (x, y, t) => `<text class="lbl" x="${x}" y="${fy(y) + 1}"${VERT ? ` transform="rotate(-90 ${x} ${fy(y) + 1})"` : ''}>${esc(t)}</text>`;   // 세로 그림에서도 글자는 바로
  const c = L.c6l;
  // 세로(VERT): 안쪽 좌표를 90° 돌려 −X(안테나)가 위, −Y(앞)가 왼쪽. 드래그 좌표는 #plan 의 CTM 으로 되돌린다
  let s = VERT ? `<svg viewBox="0 ${-W - pad} ${oy + 2 * pad + 8} ${ox + 2 * pad}" role="img" aria-label="평면도" style="max-height:80vh"><g id="plan" transform="matrix(0 1 -1 0 ${oy + pad + 8} 0)">`
    : `<svg viewBox="${-W - pad} ${-pad} ${ox + 2 * pad} ${oy + 2 * pad + 8}" role="img" aria-label="평면도">`;
  s += `<path class="wall" d="${rr(-W, -W, L.IX + W, L.IY + W, P.R_OUT, fy)} ${rr(0, 0, L.IX, L.IY, L.ri, fy)}"/>`;
  s += L.pack ? `<g data-drag="HOLD_X|HOLD_Y">${L.rails.map(r => rect(r, 'boss')).join('')}${rect(L.bat, 'part bat')}${lbl((L.bat[0] + L.bat[2]) / 2, (L.bat[1] + L.bat[3]) / 2 - 1, L.pn)}</g>`
    : rect(L.bat, 'part bat') + lbl((L.bat[0] + L.bat[2]) / 2, L.bat[1] + 3, '배터리(아랫조각)');
  for (const m of L.cols) s += circ(m, P.COL_D, 'boss') + circ(m, P.MAG_D, 'mag');
  for (const q of L.snaps) s += `<g data-drag="J${q.i + 1}_X|J${q.i + 1}_Y" data-jsnap="${q.i}">${rect(q.foot, 'part snap')}${P.SNAP_MODE ? lbl(...q.pt.map((v, j) => v + (j ? (q.k === 0 ? 3 : q.k === 1 ? -3 : 0) : (q.k === 2 ? 3 : q.k === 3 ? -3 : 0))), String(q.i + 1)) : ''}</g>`;   // 끼움 걸쇠(아랫조각 턱) — 끌면 직접 배치로
  L.side.forEach((m, i) => { s += `<g data-drag="MAG${i + 1}_X|MAG${i + 1}_Y" data-snap="${i}">${circ(m, P.COL_D, 'boss') + circ(m, P.MAG_D, 'mag')}${lbl(m[0] + (m[0] < L.IX / 2 ? 9 : -9), m[1] - 1, '자석 ' + (i + 1))}</g>`; });
  for (const [x, y] of L.ribs) s += circ([x, y], 3, 'boss');
  const man = P.STOP_MODE && !L.pack;   // 18650 은 셀 축 위 자동
  L.stops.forEach((p, i) => { const t = circ(p, P.STOP_D, 'boss stop') + lbl(p[0], p[1] - 1.2, man ? String(i + 1) : '');
    s += man ? `<g data-drag="S${i + 1}_X|S${i + 1}_Y">${t}</g>` : t; });
  if (L.stops.length) s += lbl(L.stops[0][0], L.stops[0][1] - P.STOP_D / 2 - 3, man ? '스토퍼(드래그)' : '스토퍼(자동)');
  s += rect(L.plug, 'zone') + lbl(L.c6lUsb[0], L.plug[3] + 1, L.usbw || L.pack ? 'C6L 플러그' : '배터리 케이블 플러그');
  if (L.usbw) { const u = L.usbw;   // 세운 USB-C 단자: 받침벽(+리브)·플랜지, 앞쪽 점선 = 플러그 자리
    s += `<g data-drag="USBW_CX|USBW_CY">${rect(u.plug, 'zone')}${[u.bracket, ...u.ribs, ...u.ears].map(b => rect(b, 'boss')).join('')}${u.screws.map(c => circ(c, u.bd, 'boss') + circ(c, P.INS3_HOLE, 'mag')).join('')}${rect(u.flange, 'part usb')}`
      + lbl((u.foot[0] + u.foot[2]) / 2, u.foot[3] + 1.5, 'USB-C 단자') + '</g>'; }
  if (L.ext) { const e = L.ext, hole = (() => { const p = e.at(e.a - P.EXT_W / 2, -0.2), q = e.at(e.a + P.EXT_W / 2, P.WALL + 0.2); return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])]; })();
    const lp = e.at(e.a, -6);   // 외부 충전 단자: 벽을 따라 드래그(앞·뒤 벽은 X, 옆 벽은 Y)
    s += `<g data-drag="${e.k < 2 ? 'EXT_A|' : '|EXT_A'}">${e.keeps.map(q => rect(q[0], 'zone')).join('')}${rect(e.flange, 'part usb')}${rect(e.body, 'part usb')}${e.screws.map(a => circ(e.at(a, -e.dep / 2), e.bd, 'boss')).join('')}${rect(hole, 'cut')}${lbl(lp[0], lp[1], '충전 단자')}</g>`; }
  if (L.sld) s += `<g data-drag="SLD_X|SLD_Y">${L.sld.holes.map(h => circ(h, L.sld.bd, 'boss') + circ(h, P.INS2_HOLE, 'mag')).join('')}${rect(L.sld.plate, 'part usb')}${rect(L.sld.slot, 'cut')}${lbl(P.SLD_X, L.sld.foot[3] + 1.5, '전원 스위치')}</g>`;
  s += `<g data-drag="|C6L_Y">${rect([c[2], c[1], L.c6lZone[2], c[3]], 'zone')}${rect(c, 'part c6l', 'rx="3"')}`
    + L.sma.map(([sy]) => rect([c[0] - C6L.SMA_LEN, sy - 3.2, c[0], sy + 3.2], 'part c6l')).join('')
    + lbl((c[0] + c[2]) / 2 + 8, c[3] - 3, 'C6L') + '</g>';
  s += `<g data-drag="PCB_CX|PCB_CY">${rect(L.pcb, 'part pcb')}${L.keysAll.map(k => rect([k[0] - L.pb.SW, k[1] - L.pb.SW, k[0] + L.pb.SW, k[1] + L.pb.SW], 'part sw')).join('')}`
    + L.stand.map(st => circ(st, P.STANDOFF_D, 'boss')).join('') + circ(L.pcbHdr, 2.4, 'mag') + lbl((L.pcb[0] + L.pcb[2]) / 2, (L.pcb[1] + L.pcb[3]) / 2 - 1, L.lipo ? '택트 PCB' : '버튼 PCB') + '</g>';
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
  return s + (VERT ? '</g>' : '') + '</svg>';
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
  for (const [x] of L.cols.slice(0, 2)) s += rect(x - hc, 0, x + hc, ZS, 'cover') + rect(x - hc, ZS, x + hc, IH, 'lidp') + rect(x - P.MAG_D / 2, ZS - P.MAG_T, x + P.MAG_D / 2, ZS + P.MAG_T, 'mag');
  s += rect(L.bat[0], 0, L.bat[2], L.batT, 'part bat') + (L.rails?.length ? rect(L.hold[0], 0, L.hold[2], P.HOLD_RAIL, 'cover') : '');
  for (const [x] of L.stops) s += rect(x - P.STOP_D / 2, L.zStop, x + P.STOP_D / 2, IH, 'lidp');
  const c = L.c6l, p = L.pcb, pt = L.pb.T, sw = L.pb.SW, pz = IH - L.PCB_GAP - pt;
  s += rect(c[0], IH - C6L.T, c[2], IH, 'part c6l') + rect(c[0] - C6L.SMA_LEN, L.sma[0][1] - 3.2, c[0], L.sma[0][1] + 3.2, 'part c6l');
  s += rect(p[0], pz, p[2], pz + pt, 'part pcb');
  for (const [x] of L.keysAll) s += rect(x - sw, pz + pt, x + sw, pz + pt + 3.5, 'part sw') + (P.BTN_CAP === 2 ? rect(x - 5.5, pz + pt, x + 5.5, pz + pt + L.swTop, 'cap') : rect(x - P.STEM_D / 2, pz + pt, x + P.STEM_D / 2, pz + pt + P.SW_H, 'part sw'));
  if (L.cap) for (const [x] of L.keys) s += rect(x - L.cap.rf, IH, x + L.cap.rf, IH + P.CAP_FL_T, 'cap') + rect(x - L.cap.r, IH, x + L.cap.r, top + P.CAP_PROUD, 'cap');
  for (const [x] of L.stand) s += rect(x - P.STANDOFF_D / 2, IH - L.PCB_GAP, x + P.STANDOFF_D / 2, IH, 'boss');
  if (L.usbw) { const u = L.usbw;   // 분리 받침(+귀) · 뚜껑 밑 기둥 · 커넥터 플랜지
    s += rect(u.foot[0], u.z0, u.foot[2], u.top, 'cap') + u.screws.map(([x]) => rect(x - u.bd / 2, u.top, x + u.bd / 2, IH, 'lidp')).join('')
      + rect(u.flange[0], u.zc - USBC.FH / 2, u.flange[2], u.zc + USBC.FH / 2, 'part usb'); }
  if (L.ext && L.ext.k < 2) { const e = L.ext; s += rect(e.a - P.EXT_FW / 2, e.z - P.EXT_FH / 2, e.a + P.EXT_FW / 2, e.z + P.EXT_FH / 2, 'part usb'); }   // 충전 단자 플랜지(앞·뒤 벽)
  if (L.sld) { const d = L.sld, x = P.SLD_X, zp = IH - d.h; s += d.holes.map(([hx]) => rect(hx - d.bd / 2, zp, hx + d.bd / 2, IH, 'lidp')).join('')
    + rect(d.plate[0], zp - SLD_T, d.plate[2], zp, 'part usb') + rect(d.body[0], d.low, d.body[2], zp - SLD_T, 'part usb') + rect(x - 1.5, zp, x + 1.5, zp - SLD_T + P.SLD_KNOB, 'part usb'); }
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
    + (L.pack ? row(L.pn, `${L.under ? 'C6L·PCB 밑(쌓음)' : '옆'} · ${L.cn} 윗면 ${n1(L.batT)} · C6L·PCB 밑 ${n1(L.ZB)} mm`) : row('배터리 윗면 ~ C6L·PCB 밑 / 스토퍼 끝', `${n1(P.BAT_GAP)} / ${n1(P.STOP_GAP)} mm`))
    + row('뚜껑 밑 ~ PCB 윗면', n1(L.PCB_GAP) + ' mm')
    + (L.stops.length ? row('스토퍼 끝 높이(바닥판 윗면에서) / 길이', `${n1(L.zStop)} / ${n1(L.stopLen)} mm`) : '')
    + row(L.pack ? L.cn + ' 스토퍼' : '배터리 스토퍼', L.stops.length ? `${L.stops.length}개 · Ø${n1(P.STOP_D)}` : '없음')
    + row('출력 부피 윗조각 / 아랫조각', `${vol('Top')} / ${vol('Bottom')} cm³`)
    + (L.usbw ? row('USB-C 분리 받침', `${vol('Mount')} cm³ · 볼트 4개 ${n1(Math.hypot(...[0, 1].map(i => L.usbw.screws[0][i] - L.usbw.screws[2][i])))} × ${n1(Math.hypot(...[0, 1].map(i => L.usbw.screws[0][i] - L.usbw.screws[1][i])))} mm`) : '')
    + (L.cap ? row('버튼 캡', `${L.keys.length}개 · 머리 Ø${n1(2 * L.cap.r)} · 턱 Ø${n1(2 * L.cap.rf)}`) : '')
    + '</table>';
  const ins = (d, l, hole) => `M${d} 열삽입 인서트 L${n1(l)} <small>(구멍 Ø${n1(hole)})</small>`;
  $('t-parts').innerHTML = '<table><tr><th>자리</th><th>부품</th><th class="n">수량</th></tr>'
    + (P.JOIN ? row('윗조각 ↔ 아랫조각', `끼움 걸쇠 ${L.snaps.length}개 <small>(아랫조각과 한 덩어리 — 따로 살 것 없음)</small>`, '—') : row(`윗조각 ↔ 아랫조각 (네 귀퉁이${L.side.length ? ' + 옆 2곳' : ''})`, `네오디뮴 자석 Ø${n1(P.MAG_D)}×${n1(P.MAG_T)} <small>(조각마다 ${L.mags.length}, 극 맞춰 순간접착)</small>`, 2 * L.mags.length))
    + (L.lipo ? row('택트 PCB', `${L.keysAll.length}버튼 6×6 택트 모듈 ${n1(L.pb.L)}×${n1(L.pb.W)}(택트 높이 ${n1(P.SW_H)}) <small>(쓰는 버튼 ${L.keysAll.map((k, i) => L.keys.includes(k) ? i + 1 : 0).filter(Boolean).join('·')})</small>`, 1) : '')
    + row(L.lipo ? '택트 PCB ↔ 뚜껑 기둥' : '버튼 PCB ↔ 뚜껑 기둥', `${ins(3, P.INS3S_L, P.INS3_HOLE)} + M3×${L.bolts.pcb} 볼트`, L.stand.length)
    + (P.PIN_TAP ? row('C6L ↔ 뚜껑 레고 핀(밑에서 레고 구멍으로)', `${P.PIN_TAP >= 2.4 ? 'M3' : P.PIN_TAP >= 2 ? 'M2.5' : 'M2'}×${L.bolts.c6l} 볼트 + 와셔 <small>(핀 탭 구멍 Ø${n1(P.PIN_TAP)}에 셀프탭)</small>`, 2)
      : row('C6L ↔ 뚜껑', '레고 핀(뚜껑에 일체) — 볼트 없음', 2))
    + (L.usbw ? row('USB-C 단자 ↔ 분리 받침(옆으로, 책상에서)', `USB-C 패널 커넥터(플랜지 20×7, 구멍 간격 16) + ${ins(2, P.INS2_L, P.INS2_HOLE)} + M2×${L.bolts.usbc} 볼트`, '1 + 2')
        + row('분리 받침 ↔ 뚜껑 밑 기둥(세로, 위에서)', `${ins(3, P.INS3S_L, P.INS3_HOLE)} + M3×${L.bolts.mount} 볼트`, 4)
        + row('단자 → 스위치 → C6L Grove', '전선: 단자 VBUS → 스위치 → Grove 빨간선(5V), 단자 GND → Grove 검정선', 1)
      : L.lipo ? row('리튬폴리머 팩 ↔ 아랫조각 둘레 턱', `5V 리튬폴리머 팩 ${n1(P.HOLD_L)}×${n1(P.HOLD_W)}×${n1(P.HOLD_H)}(5V 출력·Type-C 충전 단자) + 양면테이프`, 1)
        + row('팩 → 스위치 → C6L Grove', '전선: 팩 빨간선 → 스위치 → Grove 빨간선, 팩 검정선 → Grove 검정선', 1)
      : L.pack ? row('18650 홀더 ↔ 아랫조각 둘레 턱', '18650 1구 홀더(선 달린 것) + 18650 셀 + 양면테이프', 1)
        + row('홀더 → 스위치 → C6L Grove', '전선: 홀더 + → 스위치 → Grove 빨간선, 홀더 − → Grove 검정선', 1)
      : row('보조배터리 → C6L', '짧은 USB-C 케이블 <small>(C6L 쪽 ㄱ자 플러그 권장)</small>', 1))
    + (L.ext ? row('외부 충전 단자 ↔ 아랫조각 벽(바깥에서)', `패널형 USB-C(플랜지 ${n1(P.EXT_FW)}×${n1(P.EXT_FH)}×${n1(P.EXT_FT)}, 벽에 묻힘)${P.EXT_HP ? ` + ${ins(2, P.INS2_L, P.INS2_HOLE)} + M2×${L.bolts.ext} 볼트` : ' + 접착'} <small>(단자 → 팩 충전 입력 선)</small>`, P.EXT_HP ? '1 + 2' : 1) : '')
    + (L.sld ? row('전원 스위치(미니 슬라이드) ↔ 뚜껑 밑 기둥(안쪽에서)', `${ins(2, P.INS2_L, P.INS2_HOLE)} + M2×${L.bolts.sld} 볼트`, 2) : '')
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
  $('btn-stl-Mount').hidden = !m.L.usbw;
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

// ---- 평면도 드래그: data-drag="X키|Y키"(C6L 은 Y 만). 옆 자석(data-snap)은 가까운 벽으로 붙인 값을 저장 ----
let drag = null;
const svgPt = e => { const svg = $('v-top').querySelector('svg'), pt = new DOMPoint(e.clientX, e.clientY).matrixTransform((svg.querySelector('#plan') ?? svg).getScreenCTM().inverse()); return [pt.x, -pt.y]; };
$('v-top').addEventListener('pointerdown', e => {
  const g = e.target.closest('[data-drag]');
  if (!g || locked) return;
  if (g.dataset.jsnap != null && !P.SNAP_MODE) seedSnaps();   // 자동 걸쇠를 끌면 직접 배치로 바꾸고 그 자리부터
  const [kx, ky] = g.dataset.drag.split('|');
  drag = { kx, ky, snap: g.dataset.snap, jsnap: g.dataset.jsnap, p0: svgPt(e), v0: [P[kx], P[ky]] };
  $('v-top').setPointerCapture(e.pointerId);
  e.preventDefault();
});
$('v-top').addEventListener('pointermove', e => {
  if (!drag) return;
  const [x, y] = svgPt(e), snap = v => Math.round(v * 2) / 2;
  if (drag.kx) P[drag.kx] = clamp(drag.kx, snap(drag.v0[0] + x - drag.p0[0]));
  if (drag.ky) P[drag.ky] = clamp(drag.ky, snap(drag.v0[1] + y - drag.p0[1]));
  if (drag.snap != null) [P[drag.kx], P[drag.ky]] = layout(P).side[drag.snap].map(v => Math.round(v * 100) / 100);
  if (drag.jsnap != null) [P[drag.kx], P[drag.ky]] = layout(P).snaps[drag.jsnap].pt;   // 가까운 벽에 붙인 자리로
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
// 불러오기: 저장한 c6l-case-2p.json({params}) 또는 값만 든 JSON. 아는 항목만 범위 안으로 넣고, 없는 항목은 지금 값 그대로.
// 4조각 파일(design 없음)이면 뜻이 다른 SEAM_H·C6L_Y 는 건너뛴다(처음 열 때 이어받기와 같음)
$('btn-load').onclick = () => { if (!locked) $('file-load').click(); };
$('file-load').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f || locked) return;
  try {
    const j = JSON.parse(await f.text()), src = j?.params ?? j, four = j?.params && !['2piece', '18650', 'lipo'].includes(j.design);
    if (!src || typeof src !== 'object') throw new Error('값이 없는 파일');
    const keys = Object.keys(P).filter(k => Number.isFinite(src[k]) && !(four && ['SEAM_H', 'C6L_Y'].includes(k)));
    if (!keys.length) throw new Error('이 설계툴의 값이 하나도 없음');
    for (const k of keys) if (k !== 'PWR') P[k] = clamp(k, src[k]);
    persist(); syncControls(); rebuild(); applyLock();
    const n = Object.keys(P).length;
    banner(`${f.name} 불러옴${four ? '(4조각 파일)' : ''} — ${keys.length}개 값${keys.length < n ? ` (파일에 없는 ${n - keys.length}개는 지금 값 유지)` : ''}`, true);
    setTimeout(() => banner(''), 5000);
  } catch (err) { banner(`불러오기 실패: ${f.name} — ${err.message}`); }
};
$('btn-json').onclick = () => download(`c6l-case-${NAME}.json`, JSON.stringify(caseJson(P), null, 1), 'application/json');
for (const n of ['Top', 'Bottom', 'Keys', 'Mount'])     // 윗조각·받침은 X축 180°(뚜껑에 닿는 면이 바닥), 아랫조각은 그대로
  $('btn-stl-' + n).onclick = () => cur?.meshes?.[n] && download(`c6l_case${PWR ? NAME : '2'}_${n.toLowerCase()}.stl`, stl(cur.meshes[n], n === 'Top' || n === 'Mount' ? (x, y, z) => [x, -y, -z] : undefined), 'model/stl');
for (const id of ['ly-top', 'ly-bottom', 'ly-keys', 'ly-mount', 'ly-ref', 'lift']) $(id).addEventListener('input', show3d);

buildControls(); syncControls(); applyLock();
$('status').textContent = '형상 엔진 불러오는 중…';
draw2d();
try {
  v3 = createView($('v-3d'));
  await initCsg();
  ready = true;
  rebuild();
} catch (e) { banner('3D 를 시작하지 못했습니다: ' + e.message); }
