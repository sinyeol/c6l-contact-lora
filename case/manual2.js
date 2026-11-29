// 2조각 케이스 조립·사용 설명서 — 설계툴(index2)과 같은 값(localStorage c6lcase2.params.v1)으로 core2.model 을 만들고, 단계마다 선 그림을 그린다.
// 그리기(렌더러·선 합성·볼트/인서트/화살표)는 manual.js(4조각)와 같은 코드 — 단계·부품만 2조각용
// 그림: 색 패스(흰 면 + 약한 음영) + 법선·깊이·부품 번호 패스 → 경계·주름·실루엣을 검은 선으로 합성
import * as THREE from './vendor/three.module.min.js';
import { DEFS, defaults, model, C6L, PCB } from './core2.js';
import { initCsg, meshOf } from './csg.js';

const $ = id => document.getElementById(id);
const n1 = v => (+v).toFixed(1).replace(/\.0$/, '');

// ---- 값: 앱과 같은 저장값(없으면 기본값) ----
const DEF = Object.fromEntries(DEFS.map(d => [d[1], d]));
const P = defaults();
let fromApp = false;
try {
  const s = JSON.parse(localStorage.getItem('c6lcase2.params.v1')) ?? {};
  for (const k in P) if (Number.isFinite(s[k])) { P[k] = Math.min(DEF[k][4], Math.max(DEF[k][3], s[k])); fromApp = true; }
} catch {}
const m = model(P), L = m.L, IH = L.IH, top = IH + P.LID_T;

// ---- 렌더러 ----
const IW = 1600, IHGT = 1000;   // 그림 픽셀(화면에는 절반 크기로 → 선이 또렷)
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(IW, IHGT, false);
const rtC = new THREE.WebGLRenderTarget(IW, IHGT, { samples: 4 });
const rtN = new THREE.WebGLRenderTarget(IW, IHGT, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const VS = `varying vec3 vN; varying float vD;
void main() { vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.); vD = -mv.z; gl_Position = projectionMatrix * mv; }`;
const colorMat = c => new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(c) } }, vertexShader: VS,
  fragmentShader: `uniform vec3 uC; varying vec3 vN; varying float vD;
  void main() { vec3 n = normalize(vN); float s = .80 + .20 * max(dot(n, normalize(vec3(-.3, .5, .8))), 0.); gl_FragColor = vec4(uC * s, 1.); }` });
const ndMat = id => new THREE.ShaderMaterial({ uniforms: { uId: { value: id } }, vertexShader: VS,
  fragmentShader: `uniform float uId; varying vec3 vN; varying float vD; void main() { gl_FragColor = vec4(normalize(vN).xy, uId, vD); }` });
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: { tC: { value: rtC.texture }, tN: { value: rtN.texture }, px: { value: new THREE.Vector2(2 / IW, 2 / IHGT) } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `uniform sampler2D tC, tN; uniform vec2 px; varying vec2 vUv;
  vec4 T(float x, float y) { return texture2D(tN, vUv + vec2(x, y) * px); }
  void main() {
    vec4 c = T(0., 0.), l = T(-1., 0.), r = T(1., 0.), u = T(0., 1.), d = T(0., -1.);
    float e = step(.3, max(max(length(l.xy - c.xy), length(r.xy - c.xy)), max(length(u.xy - c.xy), length(d.xy - c.xy))));   // 주름
    e = max(e, step(.5, max(max(abs(l.z - c.z), abs(r.z - c.z)), max(abs(u.z - c.z), abs(d.z - c.z)))));                    // 부품 경계·실루엣
    e = max(e, step(.6, max(abs(l.w + r.w - 2. * c.w), abs(u.w + d.w - 2. * c.w))));                                         // 깊이 단차
    gl_FragColor = mix(texture2D(tC, vUv), vec4(.08, .08, .08, 1.), e);
  }` }));
const quadScene = new THREE.Scene(); quadScene.add(quad);
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

// ---- 형상 ----
const WHITE = 0xffffff, OLD = 0xeeeeee, ELEC = 0xd4d4d4, METAL = 0xb8b8b8, INK = 0x151515;
let geoms = {};
const geoOf = mesh => { let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(mesh.pos, 3)); g.setIndex(new THREE.BufferAttribute(mesh.idx, 1)); g = g.toNonIndexed(); g.computeVertexNormals(); return g; };
const obj = (geo, color) => { const o = new THREE.Mesh(geo); o.userData.color = color; return o; };
const V = (...a) => new THREE.Vector3(...a);
// a → b 원기둥(반지름 r1→r2)
function cyl(a, b, r1, r2 = r1, color = METAL, seg = 40) {
  const d = new THREE.Vector3().subVectors(b, a), o = obj(new THREE.CylinderGeometry(r2, r1, d.length(), seg), color);
  o.position.copy(a).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.clone().normalize()); return o;
}
const boxO = (x0, y0, z0, x1, y1, z1, color = ELEC) => { const o = obj(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), color); o.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return o; };
// 화살표: from → to (끝에 원뿔)
function arrow(from, to) {
  const g = new THREE.Group(), d = new THREE.Vector3().subVectors(to, from), n = d.clone().normalize(), head = Math.min(6, d.length() * .5);
  const neck = to.clone().addScaledVector(n, -head);
  g.add(cyl(from, neck, .7, .7, INK, 12), cyl(neck, to, 2.4, 0.01, INK, 24)); return g;
}
// 볼트·인서트·와셔: 들어갈 자리(p, 구멍 입구)와 방향(dir)을 주면 ex 만큼 떨어진 곳에 두고 화살표를 그린다
const HEAD = { 3: [5.5, 3], 2: [3.8, 2] };
function bolt(p, dir, M, len, ex = 14, washer = false) {
  const g = new THREE.Group(), s = p.clone().addScaledVector(dir, -ex), [hd, hh] = HEAD[M];
  g.add(cyl(s.clone().addScaledVector(dir, -hh), s, hd / 2), cyl(s, s.clone().addScaledVector(dir, len), M / 2 - .1));
  if (washer) { const w = p.clone().addScaledVector(dir, -ex * .45); g.add(cyl(w.clone().addScaledVector(dir, -.5), w, 3.5)); }
  if (ex > len + 4) g.add(arrow(s.clone().addScaledVector(dir, len + 1.5), p.clone().addScaledVector(dir, -1)));
  return g;
}
function insert(p, dir, d, len, ex = 12) {
  const g = new THREE.Group(), s = p.clone().addScaledVector(dir, -ex), r = d / 2 + .2;
  g.add(cyl(s, s.clone().addScaledVector(dir, len), r));
  for (const f of [.2, .6]) g.add(cyl(s.clone().addScaledVector(dir, len * f), s.clone().addScaledVector(dir, len * f + len * .25), r + .35));
  if (ex > len + 4) g.add(arrow(s.clone().addScaledVector(dir, len + 1.5), p.clone().addScaledVector(dir, -1)));
  return g;
}
const UP = V(0, 0, 1), DOWN = V(0, 0, -1);
// 미니 슬라이드 스위치(그림용 근사): 고정판 + 몸통 + 손잡이
function slideSwitch(dz = 0) {
  const s = L.sld, z = IH - s.h, g = new THREE.Group(), [x, y] = [P.SLD_X, P.SLD_Y], bl = P.SLD_HOLE_P - s.bd - 1, bw = P.SLD_BW - .6;
  g.add(boxO(s.plate[0], s.plate[1], z - .45, s.plate[2], s.plate[3], z),
    boxO(x - bl / 2, y - bw / 2, Math.max(s.low + 2.5, z - 6), x + bl / 2, y + bw / 2, z - .45),
    boxO(x - 1.5, y - 1.5, z, x + 1.5, y + 1.5, z - .45 + P.SLD_KNOB, 0x9a9a9a));
  for (const k of [-1, 0, 1]) g.add(boxO(x + k * 2.5 - .4, y - .4, s.low, x + k * 2.5 + .4, y + .4, s.low + 3, METAL));
  g.position.z = dz; return g;
}
const part = (k, d = [0, 0, 0], color = WHITE) => { const o = obj(geoms[k], color); o.position.set(...d); return o; };
// 버튼 모듈(그림용): REF_buttonPCB 와 같지만 캡은 뚜껑에 구멍이 있는 버튼에만(가운데 캡이 뚜껑을 뚫고 보이지 않게)
function buttonPCB(dz = 0, color = ELEC) {
  const g = new THREE.Group(), p = L.pcb, pz = IH - L.PCB_GAP - PCB.T;
  g.add(boxO(p[0], p[1], pz, p[2], p[3], pz + PCB.T, color));
  for (const [x, y] of L.keysAll) g.add(boxO(x - 6, y - 6, pz + PCB.T, x + 6, y + 6, pz + PCB.T + 3.5, color));
  for (const [x, y] of L.keys) g.add(cyl(V(x, y, pz + PCB.T), V(x, y, pz + PCB.T + L.swTop), 5.5, 5.5, color));
  g.position.z = dz; return g;
}

// 윗조각 + 매단 것 전부(조립이 끝난 상태)
function topAssembly(dz = 0, color = OLD) {
  const g = new THREE.Group();
  g.add(part('Top', [0, 0, 0], color), buttonPCB(), part('REF_C6L', [0, 0, 0], ELEC));
  if (geoms.Mount) g.add(part('Mount', [0, 0, 0], color), part('REF_usbc', [0, 0, 0], ELEC));
  if (L.sld) g.add(slideSwitch());
  g.position.z = dz; return g;
}
const magnet = (x, y, z0) => cyl(V(x, y, z0), V(x, y, z0 + P.MAG_T), P.MAG_D / 2, P.MAG_D / 2, METAL);

// ---- 한 장면 그리기 → { url, pts: [[x%, y%], …] } ----
// view: 'iso'(앞·왼쪽 위) | 'top' | 'front'. flip: 전체를 X 축으로 뒤집음(뚜껑 밑면 작업, 바닥 볼트)
function render(items, { view = 'iso', flip = false, marks = [], focus = null } = {}) {
  const scene = new THREE.Scene(), root = new THREE.Group();
  for (const it of items) root.add(it);
  const c = V(L.IX / 2, L.IY / 2, IH / 2);
  root.position.copy(c).negate();
  const holder = new THREE.Group(); holder.add(root); if (flip) holder.rotation.x = Math.PI;
  scene.add(holder); scene.updateMatrixWorld(true);
  const dir = view === 'top' ? V(0, -.0001, 1) : view === 'front' ? V(0, -1, .25) : V(-.55, -.95, .8);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 4000);
  cam.up.set(0, 0, 1); cam.position.copy(dir.normalize().multiplyScalar(1500)); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true);
  // 화면 맞춤: 보이는 꼭짓점을 카메라 좌표로
  const inv = cam.matrixWorldInverse, lo = V(Infinity, Infinity, 0), hi = V(-Infinity, -Infinity, 0), t = new THREE.Vector3();
  const fit = q => { q.applyMatrix4(inv); lo.min(q); hi.max(q); };
  if (focus) for (let k = 0; k < 8; k++) fit(V(focus[k & 1 ? 3 : 0], focus[k & 2 ? 4 : 1], focus[k & 4 ? 5 : 2]).applyMatrix4(root.matrixWorld));   // 확대: 이 상자만 맞춤
  else scene.traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) fit(t.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld)); });
  const asp = IW / IHGT, w = (hi.x - lo.x) * 1.08, h = (hi.y - lo.y) * 1.08, cx = (lo.x + hi.x) / 2, cy = (lo.y + hi.y) / 2, sw = Math.max(w, h * asp), sh = sw / asp;
  Object.assign(cam, { left: cx - sw / 2, right: cx + sw / 2, top: cy + sh / 2, bottom: cy - sh / 2 }); cam.updateProjectionMatrix();
  let id = 1;
  scene.traverse(o => { if (o.isMesh) { o.userData.mc = colorMat(o.userData.color); o.userData.mn = ndMat(id++); } });
  scene.traverse(o => { if (o.isMesh) o.material = o.userData.mc; });
  renderer.setRenderTarget(rtC); renderer.setClearColor(0xffffff, 1); renderer.clear(); renderer.render(scene, cam);
  scene.traverse(o => { if (o.isMesh) o.material = o.userData.mn; });
  renderer.setRenderTarget(rtN); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam);
  renderer.setRenderTarget(null); renderer.render(quadScene, quadCam);
  const url = renderer.domElement.toDataURL('image/png');
  // 표시점: 모델 좌표 → 그림 위 %
  const pts = marks.map(p => { const v = p.clone().applyMatrix4(root.matrixWorld).project(cam); return [(v.x + 1) * 50, (1 - v.y) * 50]; });
  scene.traverse(o => { if (o.isMesh) { o.userData.mc.dispose(); o.userData.mn.dispose(); if (!Object.values(geoms).includes(o.geometry)) o.geometry.dispose(); } });
  return { url, pts };
}

// ---- 철물 목록(설계툴 부품표와 같은 계산) ----
function hardware() {
  const hw = [], add = (key, h) => { const f = hw.find(x => x.key === key); if (f) { f.n += h.n; f.where += ' · ' + h.where; } else hw.push({ key, ...h }); };
  add('mag', { kind: 'magnet', n: 2 * L.mags.length, where: `조각마다 ${L.mags.length}` });
  add(`i3-${P.INS3S_L}`, { kind: 'insert', M: 3, len: P.INS3S_L, n: 4, where: '버튼 PCB 기둥', hole: P.INS3_HOLE });
  if (L.usbw) add(`i3-${P.INS3S_L}`, { kind: 'insert', M: 3, len: P.INS3S_L, n: 4, where: 'USB-C 받침 기둥', hole: P.INS3_HOLE });
  if (L.usbw) add(`i2-${P.INS2_L}`, { kind: 'insert', M: 2, len: P.INS2_L, n: 2, where: 'USB-C 받침 옆면', hole: P.INS2_HOLE });
  if (L.sld) add(`i2-${P.INS2_L}`, { kind: 'insert', M: 2, len: P.INS2_L, n: 2, where: '스위치 기둥', hole: P.INS2_HOLE });
  add(`b3-${L.bolts.pcb}`, { kind: 'bolt', M: 3, len: L.bolts.pcb, n: 4, where: '버튼 PCB' });
  add(`b3-${L.bolts.c6l}`, { kind: 'bolt', M: 3, len: L.bolts.c6l, n: 2, where: 'C6L 레고 핀' });
  add('w3', { kind: 'washer', M: 3, n: 2, where: 'C6L 레고 핀' });
  if (L.usbw) add(`b3-${L.bolts.mount}`, { kind: 'bolt', M: 3, len: L.bolts.mount, n: 4, where: 'USB-C 받침' });
  if (L.usbw) add(`b2-${L.bolts.usbc}`, { kind: 'bolt', M: 2, len: L.bolts.usbc, n: 2, where: 'USB-C 커넥터' });
  if (L.sld) add(`b2-${L.bolts.sld}`, { kind: 'bolt', M: 2, len: L.bolts.sld, n: 2, where: '전원 스위치' });
  hw.forEach((h, i) => { h.id = String.fromCharCode(65 + i);
    h.name = h.kind === 'magnet' ? `네오디뮴 자석 Ø${n1(P.MAG_D)}×${n1(P.MAG_T)}` : h.kind === 'insert' ? `M${h.M} 열 인서트 L${n1(h.len)}` : h.kind === 'washer' ? `M${h.M} 와셔` : `M${h.M}×${h.len} 볼트`; });
  return hw;
}
const HW = hardware(), hwOf = key => HW.find(h => h.key === key);
// 실제 크기 그림(mm 단위 SVG — 100% 로 인쇄하면 1:1)
function hwIcon(h) {
  const s = 'fill="#fff" stroke="#151515" stroke-width=".25"';
  if (h.kind === 'magnet') { const w = P.MAG_T + .6, H = P.MAG_D + .6;
    return `<svg width="${w}mm" height="${H}mm" viewBox="0 0 ${w} ${H}"><rect x=".3" y=".3" width="${P.MAG_T}" height="${P.MAG_D}" rx=".3" ${s}/><path d="M${.3 + P.MAG_T / 2},.3 v${P.MAG_D}" stroke="#151515" stroke-width=".12" stroke-dasharray=".4 .3"/></svg>`; }
  if (h.kind === 'bolt') { const [hd, hh] = HEAD[h.M], w = hh + h.len + .6, H = hd + .6, y0 = H / 2;
    let th = ''; for (let x = hh + .6; x < hh + h.len; x += .5) th += `M${x + .3},${y0 - h.M / 2} l-.3,${h.M}`;
    return `<svg width="${w}mm" height="${H}mm" viewBox="0 0 ${w} ${H}"><rect x=".3" y=".3" width="${hh}" height="${hd}" rx=".4" ${s}/><rect x="${hh + .3}" y="${y0 - h.M / 2}" width="${h.len}" height="${h.M}" ${s}/><path d="${th}" fill="none" stroke="#151515" stroke-width=".12"/></svg>`; }
  if (h.kind === 'insert') { const d = h.hole + .4, w = h.len + .6, H = d + .6;
    let k = ''; for (let x = .6; x < h.len; x += .55) k += `M${x},.3 l.4,${d}M${x + .4},.3 l-.4,${d}`;
    return `<svg width="${w}mm" height="${H}mm" viewBox="0 0 ${w} ${H}"><rect x=".3" y=".3" width="${h.len}" height="${d}" ${s}/><path d="${k}" fill="none" stroke="#151515" stroke-width=".1"/><rect x=".3" y="${H / 2 - h.M / 2 + .1}" width="${h.len}" height="${h.M - .2}" fill="none" stroke="#151515" stroke-width=".12" stroke-dasharray=".4 .3"/></svg>`; }
  return `<svg width="8mm" height="8mm" viewBox="0 0 8 8"><circle cx="4" cy="4" r="3.5" ${s}/><circle cx="4" cy="4" r="1.7" ${s}/></svg>`;
}
const chip = (key, n) => { const h = hwOf(key); return h ? `<div class="chip"><b>${h.id}</b>${hwIcon(h)}<span>${n ?? h.n}×</span></div>` : ''; };

// ---- 단계 ----
const pcbZ = IH - L.PCB_GAP - PCB.T, u = L.usbw, ZS = L.ZS;
const stepsTop = () => [
  { t: '자석 붙이기', chips: [chip('mag')], tool: '순간접착제',
    txt: `아랫조각 기둥 4곳에 자석을 접착해 넣는다. 그 위에 짝 자석을 하나씩 붙여 둔 채 윗면에 접착제를 조금 바르고, 윗조각을 덮어 눌렀다가 굳으면 든다 — <b>짝 자석이 윗조각에 옮겨 붙어 극이 저절로 맞는다.</b>`,
    items: () => [part('Bottom'), ...L.mags.flatMap(([x, y]) => [magnet(x, y, ZS + 10), magnet(x, y, ZS + 10 + P.MAG_T + 1.5), arrow(V(x, y, ZS + 30), V(x, y, ZS + 2))]),
      part('Top', [0, 0, 42], OLD)] },
  { t: '윗조각에 인서트 넣기', chips: [chip(`i3-${P.INS3S_L}`, 4 + (u ? 4 : 0)), L.sld ? chip(`i2-${P.INS2_L}`, 2) : ''], tool: '인두',
    txt: `윗조각을 뒤집는다. 버튼 PCB 기둥 4곳${u ? '·USB-C 받침 기둥 4곳' : ''}에 M3, ${L.sld ? '스위치 기둥 2곳에 M2 를 ' : ''}인두로 녹여 넣는다. <b>수직으로, 기둥 끝과 같은 높이까지.</b>`,
    items: () => [part('Top'), ...L.stand.map(c => insert(V(c[0], c[1], IH - L.PCB_GAP), UP, P.INS3_HOLE, P.INS3S_L, 16)),
      ...(u ? u.screws.map(c => insert(V(c[0], c[1], IH - u.hp), UP, P.INS3_HOLE, P.INS3S_L, 16)) : []),
      ...(L.sld ? L.sld.holes.map(h => insert(V(h[0], h[1], IH - L.sld.h), UP, P.INS2_HOLE, P.INS2_L, 14)) : [])], flip: true },
  { t: '버튼 모듈 달기', chips: [chip(`b3-${L.bolts.pcb}`)], tool: '육각 렌치 2.5',
    txt: `부속 캡을 끼운 채로 캡을 버튼 구멍에 맞춰 넣고 4곳을 조인다. <b>먼저 헤더 핀을 빼고 선을 납땜해 둔다(배선 단계).</b>`,
    items: () => [part('Top', [0, 0, 0], OLD), buttonPCB(-22),
      ...L.stand.map(c => bolt(V(c[0], c[1], pcbZ - 22), UP, 3, L.bolts.pcb, 12)),
      arrow(V(L.pcb[2] + 6, (L.pcb[1] + L.pcb[3]) / 2, pcbZ - 18), V(L.pcb[2] + 6, (L.pcb[1] + L.pcb[3]) / 2, pcbZ - 4))], flip: true },
  { t: 'C6L 달기', chips: [chip(`b3-${L.bolts.c6l}`), chip('w3')], tool: '육각 렌치 2.5',
    txt: `SMA 두 개를 왼쪽 벽 구멍에 비스듬히(약 ${n1(L.tilt * 180 / Math.PI)}°) 꽂은 뒤, Grove 쪽을 눌러 C6L 뒷면 레고 구멍을 핀 2개에 끼운다. 와셔를 대고 볼트로 핀의 탭 구멍에 조인다. <b>세게 조이지 않는다(플라스틱 탭).</b>`,
    items: () => { const z = IH - C6L.T - 20; return [part('Top', [0, 0, 0], OLD), buttonPCB(0, OLD), part('REF_C6L', [0, 0, -20], ELEC),
      ...L.pins.map(p => bolt(V(p[0], p[1], z - .5), UP, 3, L.bolts.c6l, 14, true)),
      arrow(V(L.c6l[2] + 5, L.c6l[3] - 3, z + 2), V(L.c6l[2] + 5, L.c6l[3] - 3, IH - C6L.T - 2))]; }, flip: true },
  ...(L.sld ? [{ t: '전원 스위치 달기', chips: [chip(`b2-${L.bolts.sld}`, 2)], tool: '육각 렌치 1.5',
    txt: `손잡이를 윗면의 긴 구멍에 넣고 고정판을 기둥 2개에 조인다. 손잡이는 윗면 위로 약 ${n1(L.sld.proud)}mm 나온다.`,
    items: () => [part('Top', [0, 0, 0], OLD), buttonPCB(0, OLD), part('REF_C6L', [0, 0, 0], OLD), slideSwitch(-16),
      ...L.sld.holes.map(h => bolt(V(h[0], h[1], IH - L.sld.h - .45 - 16), UP, 2, L.bolts.sld, 10))], flip: true,
    focus: [P.SLD_X - 28, P.SLD_Y - 12, IH - 30, P.SLD_X + 28, P.SLD_Y + 24, top] }] : []),
  ...(u ? [{ t: 'USB-C 받침에 커넥터 달기', chips: [chip(`i2-${P.INS2_L}`, 2), chip(`b2-${L.bolts.usbc}`, 2)], tool: '인두 · 육각 렌치 1.5',
    txt: '책상 위에서 한다. 받침 앞면 구멍 2곳에 M2 인서트를 녹여 넣고, 커넥터 몸통을 받침 홈에 넣어 플랜지를 2곳 조인다.',
    items: () => { const d = V(u.d[0], u.d[1], 0), ex = d.clone().multiplyScalar(18), b = d.clone().negate();
      return [part('Mount'), part('REF_usbc', [ex.x, ex.y, 0], ELEC), ...u.ins.map(([a]) => bolt(V(...a).addScaledVector(b, .9), b, 2, L.bolts.usbc, 26))]; },
    focus: [Math.min(u.foot[0], u.f[0] - 20) - 4, u.foot[1] - 4, u.z0 - 2, Math.max(u.foot[2], u.f[0] + 20) + 4, u.foot[3] + 30, u.top + 2] }] : []),
  ...(u ? [{ t: 'USB-C 받침 달기', chips: [chip(`b3-${L.bolts.mount}`, 4)], tool: '육각 렌치 2.5',
    txt: `뒤집어 놓은 윗조각의 기둥 4곳에 받침 귀를 얹고 볼트 4개로 위에서 곧게 조인다. 커넥터는 ${['오른쪽(+X)', '왼쪽(−X)', '뒤(+Y)', '앞(−Y)'][P.USBW_DIR]}을 본다.`,
    items: () => [part('Top', [0, 0, 0], OLD), buttonPCB(0, OLD), part('REF_C6L', [0, 0, 0], OLD), ...(L.sld ? [slideSwitch()] : []),
      part('Mount', [0, 0, -18]), part('REF_usbc', [0, 0, -18], ELEC),
      ...u.screws.map(c => bolt(V(c[0], c[1], u.top - 3 - 18), UP, 3, L.bolts.mount, 14))], flip: true,
    focus: [u.foot[0] - 25, u.foot[1] - 25, u.z0 - 40, u.foot[2] + 25, u.foot[3] + 35, top] }] : []),
];
const stepsBottom = () => [
  { t: '보조배터리 넣기', txt: '아랫조각에 배터리를 위에서 내려놓는다. <b>출력 케이블은 USB-C 단자 쪽으로 빼 둔다.</b>',
    items: () => [part('Bottom', [0, 0, 0], OLD), part('REF_battery', [0, 0, 24], ELEC),
      arrow(V((L.bat[0] + L.bat[2]) / 2, L.bat[1] - 8, P.BAT_T + 34), V((L.bat[0] + L.bat[2]) / 2, L.bat[1] - 8, P.BAT_T + 6))] },
  { t: '케이블 꽂고 덮기', txt: '배터리 케이블을 윗조각 안 USB-C 단자에 옆으로 꽂고, 윗조각을 덮는다. 아랫조각 턱이 윗조각 홈에 들어가고 자석이 붙는다. 선이 벽 사이에 끼지 않게.',
    items: () => [part('Bottom', [0, 0, 0], OLD), part('REF_battery', [0, 0, 0], OLD), topAssembly(36, WHITE),
      arrow(V(L.IX / 2, -14, top + 40), V(L.IX / 2, -14, top + 12))] },
  { t: '안테나 끼우기', txt: `앞쪽 SMA = LoRa(${n1(P.ANT_LORA_L)}mm), 뒤쪽 = Wi-Fi(${n1(P.ANT_WIFI_L)}mm). 손으로 돌려 조이면 C6L 이 벽에 당겨져 고정된다. <b>안테나 없이 켜지 않는다.</b>`,
    items: () => [part('Bottom', [0, 0, 0], OLD), topAssembly(0, OLD), part('REF_antLoRa', [-22, 0, 0], WHITE), part('REF_antWiFi', [-22, 0, 0], WHITE),
      ...L.sma.map(([y, z]) => arrow(V(-24, y, z + 9), V(-6, y, z + 9)))] },
];

// ---- 페이지 ----
const card = (n, s, img) => `<section class="step"><div class="sn">${n}</div><div class="sh"><h3>${s.t}</h3>${s.tool ? `<span class="tool">${s.tool}</span>` : ''}</div>
  <div class="chips">${(s.chips ?? []).join('')}</div><img alt="${s.t}" src="${img}"><p>${s.txt}</p></section>`;

async function main() {
  // shortcut: 단계 그림·문장은 세운 USB-C(분리 받침)·전원 스위치·기성 캡 구성만 쓴다, 다른 구성을 실제로 만들 때 단계를 나눌 것
  if (!(P.USB_MODE === 3 && P.BTN_CAP === 2 && P.SLD_L > 0)) $('cfg').hidden = false;
  $('src').textContent = fromApp ? '설계툴에 저장된 값' : '기본값(설계툴 저장값 없음)';
  $('bat').textContent = `${n1(P.BAT_L)}×${n1(P.BAT_W)}×${n1(P.BAT_T)}mm`;
  $('size').textContent = L.outer.map(n1).join(' × ');
  $('charge').innerHTML = L.chg ? '옆면 충전 구멍 <span class="pin s">6</span>에 USB-C 충전기를 꽂는다. <b>스위치를 꺼 둔 채로도 충전된다.</b>'
    : '앞쪽 손가락 홈으로 윗조각을 들어 열고(자석), 보조배터리 충전 포트에 충전기를 꽂는다. 다 되면 다시 덮는다.';
  $('hw').innerHTML = HW.map(h => `<tr><td class="id">${h.id}</td><td>${hwIcon(h)}</td><td>${h.name}${h.hole ? ` <small>구멍 Ø${n1(h.hole)}</small>` : ''}</td><td class="n">${h.n}</td><td class="mute">${h.where}</td></tr>`).join('');
  await initCsg();
  const meshes = { ...m.bodies, ...m.refs };
  for (const [k, node] of Object.entries(meshes)) geoms[k] = geoOf(meshOf(node));
  await new Promise(r => setTimeout(r));
  // 출력 부품(출력 자세 — 설계툴 STL 과 같음)
  const prints = [['Top', '윗조각', '뒤집어서', true], ['Bottom', '아랫조각', '그대로'], ...(geoms.Mount ? [['Mount', 'USB-C 받침', '뒤집어서(귀가 바닥)', true]] : []), ...(geoms.Keys ? [['Keys', '버튼 캡', '그대로']] : [])];
  $('prints').innerHTML = prints.map(([k, name, pose, fl], i) => `<figure><img alt="${name}" src="${render([part(k)], { flip: fl }).url}"><figcaption><b>${i + 1}</b> ${name} <small>${pose}</small></figcaption></figure>`).join('');
  // 조립 단계: 윗조각 작업 → 배선 → 아랫조각·닫기
  let html = '', n = 1;
  for (const s of stepsTop()) { html += card(n++, s, render(s.items(), { flip: s.flip, focus: s.focus }).url); await new Promise(r => setTimeout(r)); }
  html += card(n++, { t: '배선', txt: $('wiring-txt').innerHTML }, '').replace(/<img[^>]*>/, $('wiring').innerHTML);
  for (const s of stepsBottom()) { html += card(n++, s, render(s.items(), { flip: s.flip, focus: s.focus }).url); await new Promise(r => setTimeout(r)); }
  $('steps').innerHTML = html;
  // 완성 그림 + 사용법 표시점
  const all = [part('Bottom', [0, 0, 0], WHITE), topAssembly(0, WHITE), part('REF_antLoRa', [0, 0, 0], WHITE), part('REF_antWiFi', [0, 0, 0], WHITE)];
  const front = L.keys.reduce((a, b) => a[1] < b[1] ? a : b), back = L.keys.reduce((a, b) => a[1] < b[1] ? b : a);
  const marks = [V(L.oled[0], L.oled[1], top), V(L.ubtn[0], L.ubtn[1], top), V(front[0], front[1], top), V(back[0], back[1], top),
    ...(L.sld ? [V(P.SLD_X, P.SLD_Y, top)] : [V(0, 0, top)]), L.chg ? V((L.chg.x0 + L.chg.x1) / 2, -P.WALL, (L.chg.z0 + L.chg.z1) / 2) : V(0, 0, 0)];
  const done = render(all, { marks });
  const names = ['화면(OLED)', 'ID 버튼(Ø3 구멍)', '버튼 A — READY', '버튼 B — STANDBY', '전원 스위치', '충전 구멍(USB-C)'];
  const shown = i => !((i === 4 && !L.sld) || (i === 5 && !L.chg));
  $('use-img').innerHTML = `<img alt="완성" src="${done.url}">` + done.pts.map((p, i) => shown(i) ? `<span class="pin" style="left:${p[0]}%;top:${p[1]}%">${i + 1}</span>` : '').join('');
  $('use-key').innerHTML = names.map((t, i) => shown(i) ? `<li><span class="pin s">${i + 1}</span>${t}</li>` : '').join('');
  document.body.classList.add('ready');
}
main().catch(e => { $('err').hidden = false; $('err').textContent = '그림을 그리지 못했어요: ' + e.message; console.error(e); });
