// 수신기 케이스 화면(index5.html) — app2.js 의 틀(사이드바·3D·표)을 따르고, 평면도 대신 옆모습을 그린다. 계산은 core-rx.js.
import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { DEFS, defaults, changedOnly, storedParams, model, printSize, boltLen, lapBoltLen, paramsJson, fromParamsJson, PART_NAMES, BED } from './core-rx.js';
import { initCsg, meshOf, stl } from './csg.js';

const KEY = 'c6lrx.params.v2', KEY1 = 'c6lrx.params.v1', LOCK_KEY = 'c6lrx.lock', UI_KEY = 'c6lrx.ui.closed';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const n1 = v => (+v).toFixed(1).replace(/\.0$/, '');
const banner = (msg, ok = false) => { $('banner').textContent = msg || ''; $('banner').hidden = !msg; $('banner').classList.toggle('ok', ok); };
const DEF = Object.fromEntries(DEFS.map(d => [d[1], d]));
const clamp = (k, v) => Math.min(DEF[k][4], Math.max(DEF[k][3], v));
const PARTS = Object.keys(PART_NAMES);
const ELEC_G = 600;   // [추정] 모니터 ~300 · Pi 4 + 방열판 ~50 · RAK5146 + USB 보드 ~40 · 변환기 ~30 · 단자 ~40 · 케이블 ~50 · 볼트·인서트 ~60 g — 실측 후 고친다

function loadParams() {
  const P = defaults();
  const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, src = storedParams(read(KEY), read(KEY1));
  for (const k in P) if (Number.isFinite(src[k])) P[k] = clamp(k, src[k]);
  return P;
}
let P = loadParams(), cur = null;
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(changedOnly(P))); } catch {} };
persist();   // 열 때 한 번 저장해 v1 옮기기를 끝낸다 — 앞으로 기본값을 고쳐도 OLD_DEFAULTS 를 늘릴 필요가 없다
let locked = (() => { try { return localStorage.getItem(LOCK_KEY) === '1'; } catch { return false; } })();
function applyLock() {
  for (const el of document.querySelectorAll('#controls input:not(#q), #controls select, #btn-reset, #btn-load')) el.disabled = locked;
  $('btn-lock').setAttribute('aria-pressed', locked);
  $('btn-lock').textContent = locked ? '잠김 — 풀기' : '잠금';
}

// ---- 사이드바 ----
const closed = (() => { try { return new Set(JSON.parse(localStorage.getItem(UI_KEY)) ?? []); } catch { return new Set(); } })();
const base = defaults();
function refreshSide() {
  const q = $('q').value.trim().toLowerCase();
  for (const det of $('controls').querySelectorAll('details')) {
    let shown = 0, changed = 0;
    for (const row of det.querySelectorAll('[data-row]')) {
      const k = row.dataset.row, mod = P[k] !== base[k];
      row.hidden = !!q && !`${DEF[k][2]} ${k}`.toLowerCase().includes(q);
      row.classList.toggle('mod', mod);
      shown += !row.hidden; changed += mod;
    }
    det.hidden = !shown;
    det.querySelector('.chg').textContent = changed ? `${changed}개 기본값과 다름` : '';
    det.open = !!q || !closed.has(det.dataset.g);
  }
}
function buildControls() {
  let h = '<div class="search"><input type="search" id="q" placeholder="항목 찾기 (예: 모니터, 탭, R)" aria-label="항목 찾기"></div>';
  for (const g of [...new Set(DEFS.map(d => d[0]))]) {
    h += `<details data-g="${esc(g)}"><summary>${esc(g)} <span class="chg"></span></summary>`;
    for (const [, key, label, min, max, step, unit] of DEFS.filter(d => d[0] === g))
      h += `<div class="row" data-row="${key}"><label for="n-${key}">${esc(label)} <span style="color:var(--mute)">${esc(unit)}</span></label>`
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
  $('controls').addEventListener('input', e => {
    if (e.target.id === 'q') return refreshSide();
    const k = e.target.dataset.key, v = parseFloat(e.target.value);
    if (!k || !Number.isFinite(v)) return;
    P[k] = v;
    for (const el of $('controls').querySelectorAll(`[data-key="${k}"]`)) if (el !== e.target) el.value = v;
    persist(); schedule(); refreshSide();
  });
}
const syncControls = () => { for (const k in P) for (const el of $('controls').querySelectorAll(`[data-key="${k}"]`)) el.value = P[k]; refreshSide(); };

// ---- 3D ----
const COL = { Front: 0xE8E4DA, Shield: 0x2b2b2e, Bottom: 0xDCD8CE, Top: 0xE8E4DA, Rear: 0xD9D5CB, RearMod: 0x8f969e, Deck: 0xcfd6dc, Cap: 0xC4BEB2, FrameL: 0xC9A27A, FrameR: 0xC9A27A,
  REF_monitor: 0x111216, REF_pi: 0x1f7a3a, REF_rak: 0x2f5bbf, REF_buck: 0xb8862b, REF_antenna: 0x1a1a1a, REF_fpc: 0xc8a032, REF_fan: 0x1a1a1a };
function createView(el) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0xf4f2ee);
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, 1, 1, 5000);
  camera.up.set(0, 0, 1);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8378, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-120, -200, 260); scene.add(key);
  const controls = new OrbitControls(camera, renderer.domElement);
  const paint = () => renderer.render(scene, camera);
  controls.addEventListener('change', paint);
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x333333, transparent: true, opacity: .35 });
  const groups = {};
  let fitted = false;
  new ResizeObserver(() => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); paint(); }).observe(el);
  return {
    set(name, mesh) {
      if (groups[name]) { scene.remove(groups[name]); groups[name].traverse(o => o.geometry?.dispose()); }
      let geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(mesh.pos, 3));
      geo.setIndex(new THREE.BufferAttribute(mesh.idx, 1));
      const g = new THREE.Group(), ref = name.startsWith('REF');
      if (!ref) g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), edgeMat));
      geo = geo.toNonIndexed(); geo.computeVertexNormals();
      g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: COL[name], roughness: .7, transparent: ref, opacity: ref ? .55 : 1, depthWrite: !ref })));
      groups[name] = g; scene.add(g);
    },
    show(on, lift, dirs) {
      for (const [n, g] of Object.entries(groups)) { g.visible = on(n); const d = dirs[n] ?? [0, 0, 0]; g.position.set(d[0] * lift, d[1] * lift, d[2] * lift); }
      paint();
    },
    fit(L) {
      if (fitted) return; fitted = true;
      const c = new THREE.Vector3(L.WIN / 2, L.DEPTH / 2, L.HEIGHT / 2), d = 420;
      controls.target.copy(c); camera.position.set(c.x + d * .55, c.y - d * .8, c.z + d * .45); controls.update();
    },
  };
}
let v3;
const layerOn = n => n.startsWith('REF') ? $('ly-ref').checked : $('ly-' + n).checked;
const show3d = () => { $('lift-n').textContent = $('lift').value; cur && v3?.show(layerOn, +$('lift').value, cur.m.L.outDir); };

// ---- 옆모습 (오른쪽에서: Y 오른쪽, Z 위) ----
function sideSvg(L) {
  const fz = z => -z, pt = ([y, z]) => `${y.toFixed(2)},${fz(z).toFixed(2)}`, path = pts => 'M' + pts.map(pt).join(' L') + ' Z';
  const lbl = ([y, z], t, extra = '') => `<text class="lbl" x="${y}" y="${fz(z) + 1}" ${extra}>${esc(t)}</text>`;
  const pad = 14, [, D, H] = L.outer, FL = P.FRAME_LIP;
  let s = `<svg viewBox="${-FL - pad} ${-H - pad} ${D + FL + pad + 44} ${H + 2 * pad}" role="img" aria-label="옆모습">`;
  s += `<path class="frame-rx" d="${path(L.FRAME_OUT)}"/>`;
  for (const pp of Object.values(L.panels)) s += `<path class="panel-rx" d="${path(pp)}"/>`;
  for (const lp of L.laps) s += `<path class="lap-rx" d="${path(lp)}"/>`;
  s += `<path class="shield-rx" d="${path(L.shield)}"/>`;
  s += `<path class="panel-rx" d="${path(L.railLo)}"/><path class="panel-rx" d="${path(L.railHi)}"/>`;
  const F = L.F, nb = [F(L.sLo, L.nb0), F(L.sHi, L.nb0), F(L.sHi, L.nBack), F(L.sLo, L.nBack)];
  s += `<path class="zone" d="${path(nb)}"/>` + lbl(F((L.sLo + L.sHi) / 2, (L.nb0 + L.nBack) / 2), '플러그 자리', `transform="rotate(${-P.THETA} ${F((L.sLo + L.sHi) / 2, (L.nb0 + L.nBack) / 2)[0]} ${fz(F((L.sLo + L.sHi) / 2, (L.nb0 + L.nBack) / 2)[1]) + 1})"`);
  s += `<path class="part mon-rx" d="${path(L.monQuad)}"/>`;
  const w0 = F(L.sc - L.ah / 2, -0.6), w1 = F(L.sc + L.ah / 2, -0.6);
  s += `<line class="win-rx" x1="${w0[0]}" y1="${fz(w0[1])}" x2="${w1[0]}" y2="${fz(w1[1])}"/>`;
  const sw = F(L.sc, -9); s += lbl(sw, '화면', `transform="rotate(${-P.THETA} ${sw[0]} ${fz(sw[1]) + 1})"`);
  for (const [k, [y0, z0, y1, z1]] of Object.entries(L.tb)) s += `<rect class="${k === 'wall' ? 'lap-rx' : 'rmod-rx'}" x="${y0}" y="${fz(z1)}" width="${y1 - y0}" height="${z1 - z0}"/>`;   // 단자함 벽 · 단자 판 · 선반
  s += `<circle class="part" cx="${L.ant[0]}" cy="${fz(L.ant[1])}" r="${L.antD / 2}"/>` + lbl([L.ant[0] + 1.5, L.ant[1] - L.antD / 2 - 4], '안테나', 'style="text-anchor:start"');
  for (const b of L.boards) s += `<rect class="part board-rx" x="${b.y0}" y="${fz(b.z1)}" width="${b.y1 - b.y0}" height="${b.z1 - b.z0}"/>`;
  const bl = L.boards.reduce((a, b) => (b.z1 > a.z1 ? b : a));
  s += lbl([(bl.y0 + bl.y1) / 2, bl.z1 + 2], '보드(겹쳐 보임)');
  if (L.fpc) { const fc = L.fpc.poly.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]); s += `<path class="fpc-rx" d="${path(L.fpc.poly)}"/>` + lbl([fc[0] + P.FPCA_W / 2 + 4, fc[1]], 'FPC'); }
  for (const b of L.BOLTS) s += `<circle class="boss" cx="${b[0]}" cy="${fz(b[1])}" r="${P.SCREW_CLR / 2}"/>`;
  const byZ = {};   // 같은 높이 구멍(USB-C·DC 잭)은 이름을 한 줄로
  for (const [name, , z, , hz] of L.holesR) { s += `<rect class="cut" x="${L.tb.plate[0]}" y="${fz(z + hz)}" width="${P.TB_PT}" height="${2 * hz}"/>`; (byZ[z] ??= []).push(name); }
  for (const [z, ns] of Object.entries(byZ)) s += `<text class="lbl" x="${L.P3[0] + 2}" y="${fz(+z) + 1}" style="text-anchor:start">${esc(ns.join(' · '))}</text>`;
  // 치수: 깊이(아래), 높이(뒤), 화면 중심 높이
  const yb = -FL - 6, yr = D + 26;   // 높이 치수는 뒷판 구멍 이름(USB-C · 12V DC) 오른쪽에
  s += `<g class="dim"><line x1="${-FL}" y1="${fz(yb)}" x2="${D - FL}" y2="${fz(yb)}"/><text x="${D / 2 - FL}" y="${fz(yb) + 4.5}" style="font-size:3.6px">깊이 ${n1(D)} mm</text></g>`;
  s += `<g class="dim"><line x1="${yr + 10}" y1="${fz(-FL)}" x2="${yr + 10}" y2="${fz(H - FL)}"/><text x="${yr + 13}" y="${fz(H / 2)}" style="font-size:3.6px" transform="rotate(-90 ${yr + 13} ${fz(H / 2)})">높이 ${n1(H)} mm</text></g>`;
  return s + '</svg>';
}

function tables(m, meshes) {
  const L = m.L, row = (...v) => `<tr>${v.map((x, i) => `<td${i ? ' class="n"' : ''}>${x}</td>`).join('')}</tr>`;
  const vol = n => meshes ? meshes[n].volume / 1000 : NaN, total = meshes ? PARTS.reduce((a, n) => a + vol(n), 0) : NaN;
  const size = n => meshes ? printSize(meshes[n], m.printMap(n)).map(n1).join(' × ') : '…';
  $('t-summary').innerHTML = '<table>'
    + row('바깥 (폭×깊이×높이)', L.outer.map(n1).join(' × ') + ' mm')
    + row('화면 중심 높이 / 앞면 각도', `${n1(L.screenZ)} mm / ${P.THETA}°`)
    + row('판 모서리 R (바깥 / 안쪽)', `${n1(P.CORNER_R)} / ${n1(Math.max(P.CORNER_R - P.T, 0.3))} mm`)
    + row('볼트 (프레임 한쪽 / 판 이음)', `${L.bolts}개 · M3×${boltLen(P)} / ${L.lapBolts}개 · M3×${lapBoltLen(P)} 접시머리`)
    + row('점 그릴 구멍 (앞 / 뒤 / 팬 자리)', `${L.grille.front} / ${L.grille.rear} / ${L.grille.fan}`)
    + row('보드 윗면 높이', Object.entries(L.tops).map(([k, v]) => `${k} ${n1(v)}`).join(' · ') + ' mm')
    + PARTS.map(n => row(`${PART_NAMES[n]} 출력 크기 · 부피`, `${size(n)} mm · ${meshes ? n1(vol(n)) : '…'} cm³`)).join('')
    + row('PLA 추정 (채움 감안 × 0.6)', meshes ? `${Math.round(total * 1.24 * 0.6)} g` : '…')
    + row('내부 안테나 (왼쪽 프레임 안쪽 면)', L.fpc ? `${n1(P.FPCA_L)} × ${n1(P.FPCA_W)} mm · 기울기 ${P.FPCA_TILT}° · 가까운 금속 ${[...L.fpc.clr].sort((a, b) => a[1] - b[1]).slice(0, 2).map(([k, d]) => `${k} ${n1(d)}`).join(' · ')} mm` : '안 씀')
    + row('전체 무게 추정', meshes ? `약 ${n1((total * 1.24 * 0.6 + ELEC_G) / 1000)} kg <small>(전자부품 ${ELEC_G} g 추정 포함)</small>` : '…')
    + '</table>';
  $('t-parts').innerHTML = '<table><tr><th>자리</th><th>부품</th><th class="n">수량</th></tr>'
    + row('판 탭 (안쪽에서 박음)', `M3 열압입 인서트 <small>(구멍 Ø${n1(P.INSERT_HOLE)}, 길이 ≤ ${n1(P.TAB_T - 0.5)})</small>`, 2 * L.bolts)
    + row('이음 겹침판 보스 (안쪽에서 박음)', `M3 열압입 인서트 <small>(길이 ≤ ${n1(P.LAP_T + P.LAP_BOSS_H - 0.5)})</small>`, L.lapBolts)
    + row('판 이음 (바깥에서, 이음마다 2개)', `M3×${lapBoltLen(P)} 접시머리 볼트 <small>(ISO 10642)</small>`, L.lapBolts)
    + row('옆 프레임 → 판 탭 (바깥에서)', `M3×${boltLen(P)} 볼트`, 2 * L.bolts)
    + row('보드 → 바닥판·선반 기둥', `M2.5×6 셀프탭 나사 <small>(기둥 구멍 Ø${n1(P.SO_HOLE)})</small>`, 12)
    + row('앞판 레일', 'LESOWN 8.8" 1920×480 터치 모니터', 1)
    + row('모니터 → 파이', `micro↔mini HDMI FPC 케이블 <small>(파이 쪽은 ㄱ자 90° 머리 — 뒤 여유 ${n1(P.PI_REAR_GAP)}mm, 곧은 머리는 안 들어감)</small>`, 1)
    + row('단자 판', `패널형 USB-C <small>(나사 간격 ${n1(P.USBC_SCREW_PITCH_GUESS)} 추정)</small>`, 1)
    + row('단자 판', `12V DC 잭 (패널형, 구멍 Ø${n1(P.DC_D)}) <small>(플러그가 들어갈 깊이 ${n1(P.TB_DEPTH)}mm)</small>`, 1)
    + row('위판 안쪽 안테나 자리 (3곳 중 2곳)', '920MHz 막대 안테나 + u.FL–SMA 케이블, 케이블 타이 <small>(폭 4.8 이하, 2개)</small>', 1)
    + (L.fpc ? row('왼쪽 프레임 안쪽 (붙임 자리)', `920MHz FPC 안테나, u.FL 케이블 <small>(길이 ≤ ${n1(P.FPCA_L)} · 폭 ≤ ${n1(P.FPCA_W)} — RAK5146 은 안테나 단자가 하나라 위판 막대 안테나와 둘 중 하나만 꽂음)</small>`, 1) : '')
    + row('단자 판 → 바닥판 단자함 홈 (위에서 끼움)', '나사 없음 <small>(선반이 위에서 눌러 잡음)</small>', '—')
    + row('단자함 마개 → 뒷판 창 (뒤에서 눌러 끼움)', `나사 없음 <small>(다리 돌기가 함 벽 홈에 걸림. 케이블 구멍 폭 ${n1(P.CAP_HOLE)}, 케이블을 꽂은 채 끼우고 뺌)</small>`, '—')
    + row('보드 선반 → 단자함 벽 (위에서)', `M2.5×8 셀프탭 나사 <small>(앞쪽 2곳, 뒤 끝은 뒷판 안쪽 턱 밑에 끼움)</small>`, 2)
    + row('앞 그릴 가림판 → 앞판 홈 (오른쪽 프레임 떼고 옆에서 밀어 넣음)', `나사 없음 <small>(위·아래 45° 홈, 틈 ${n1(P.SHIELD_FIT)} — 프레임을 닫으면 좌우로 못 빠짐. 검은색으로 뽑으면 그릴 너머가 어둡게 보임)</small>`, '—')
    + row('뒷판 팬 자리 (선택, 안쪽에서)', '40×40×10mm 5V 팬 <small>(나사 간격 32, 바람이 밖으로 나가게)</small>', 1)
    + row('팬 → 뒷판 받침', 'M3×14 볼트 + M3 열압입 인서트 <small>(길이 ≤ 4, 바깥 0.8mm 는 막힘)</small>', '각 4')
    + row('바닥판 밑', '실리콘 고무발 (미끄럼 방지)', 4)
    + row('바닥판', '라즈베리파이', 1)
    + row('보드 선반', 'RAK5146 USB · 12V→5V 변환기', '각 1')
    + row('변환기 → 파이', '5V 전선을 GPIO 5V·GND 핀(2·6번)에 <small>(파이 USB-C 플러그를 안 써서 뒤 여유를 아낌)</small>', 1)
    + '</table>';
  const warn = [...m.warn];
  if (meshes) for (const n of PARTS) { const z = printSize(meshes[n], m.printMap(n)); if (Math.max(z[0], z[1]) > BED - 4 || z[2] > BED - 4) warn.push(['error', `${PART_NAMES[n]} 출력 크기 ${z.map(n1).join('×')} 가 X1C 베드보다 큼`]); }
  $('t-warn').innerHTML = warn.length ? `<table><tr><th>수준</th><th>내용</th></tr>${warn.map(([lv, t]) => `<tr class="w-${lv}"><td class="lv ${lv}">${lv}</td><td>${esc(t)}</td></tr>`).join('')}</table>`
    : '<div class="empty lv ok">문제 없음</div>';
}

// ---- 재계산: 옆모습·표는 바로, 3D 는 입력이 멈춘 뒤 ----
let timer = 0, ready = false;
function draw2d() {
  const m = model(P);
  $('v-side').innerHTML = sideSvg(m.L);
  tables(m, cur?.meshes);
  return m;
}
const schedule = () => { draw2d(); clearTimeout(timer); timer = setTimeout(rebuild, 200); };
function rebuild() {
  const m = model(P);
  let meshes = null;
  if (ready && m.warn.some(w => w[0] === 'error')) banner('옆모습·프레임 값이 맞지 않아 3D 를 다시 그리지 않았습니다 — 경고 표를 보세요');
  else if (ready) {
    const t0 = performance.now();
    try {
      meshes = {};
      for (const [n, node] of [...Object.entries(m.bodies), ...Object.entries(m.refs)]) { meshes[n] = meshOf(node); v3.set(n, meshes[n]); }
      v3.fit(m.L);
      $('status').textContent = `계산 ${Math.round(performance.now() - t0)} ms`;
      banner('');
    } catch (e) { banner('형상 계산 실패: ' + e.message); meshes = null; }
  }
  cur = { m, meshes };
  draw2d(); show3d();
}

function download(name, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('btn-reset').onclick = () => { if (locked) return; P = defaults(); persist(); syncControls(); rebuild(); };
$('btn-lock').onclick = () => { locked = !locked; try { localStorage.setItem(LOCK_KEY, locked ? '1' : '0'); } catch {} applyLock(); };
// 불러오기: 이 툴이 저장한 params.json(= case-rx/params.json 모양) 또는 값만 든 JSON. 아는 항목만 범위 안으로, 없는 항목은 지금 값
$('btn-load').onclick = () => { if (!locked) $('file-load').click(); };
$('file-load').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f || locked) return;
  try {
    const j = JSON.parse(await f.text());
    if (!j || typeof j !== 'object') throw new Error('값이 없는 파일');
    const src = fromParamsJson(j.params ?? j), keys = Object.keys(P).filter(k => Number.isFinite(src[k]));
    if (!keys.length) throw new Error('이 설계툴의 값이 하나도 없음');
    for (const k of keys) P[k] = clamp(k, src[k]);
    persist(); syncControls(); rebuild(); applyLock();
    const n = Object.keys(P).length;
    banner(`${f.name} 불러옴 — ${keys.length}개 값${keys.length < n ? ` (파일에 없는 ${n - keys.length}개는 지금 값 유지)` : ''}`, true);
    setTimeout(() => banner(''), 5000);
  } catch (err) { banner(`불러오기 실패: ${f.name} — ${err.message}`); }
};
$('btn-json').onclick = () => download('params.json', JSON.stringify(paramsJson(P), null, 1), 'application/json');
for (const n of PARTS) $('btn-stl-' + n).onclick = () => cur?.meshes?.[n] && download(`rx_case_${n.toLowerCase()}.stl`, stl(cur.meshes[n], cur.m.printMap(n)), 'model/stl');
for (const id of [...PARTS.map(n => 'ly-' + n), 'ly-ref', 'lift']) $(id).addEventListener('input', show3d);

buildControls(); syncControls(); applyLock();
$('status').textContent = '형상 엔진 불러오는 중…';
cur = { m: draw2d(), meshes: null };
try {
  v3 = createView($('v-3d'));
  await initCsg();
  ready = true;
  rebuild();
} catch (e) { banner('3D 를 시작하지 못했습니다: ' + e.message); }
