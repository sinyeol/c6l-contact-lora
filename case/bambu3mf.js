// 뱀부랩 X1C 용 Bambu Studio 프로젝트 3MF (브라우저·node 공용, 의존성 없음)
// 부품을 출력 자세(뚜껑 뒤집음)로 바닥 z=0 에 놓고 플레이트에 나눠 담는다: 1 = 뚜껑·통·격판, 2 = 바닥(+출력 캡).
// 프린터·필라멘트·공정 프리셋은 Bambu Studio 에서 지금 고른 것을 쓰고(project_settings 없음), 부품마다 벽·채움·서포트만 덮어쓴다.
// 구조는 Bambu Studio 가 저장하는 형식(3D/Objects/object_N.model + 컴포넌트, Metadata/model_settings.config 의 <plate>)을 따른다.

export const BED = 256;                     // X1C 베드 256×256
const PLATE_STRIDE = BED * 1.2;             // Bambu Studio 플레이트 사이 간격(베드 폭 × (1 + 1/5)), 2개면 가로로 나란히
const GAP = 8;                              // 같은 플레이트 부품 사이 틈
// 부품별: 이름, 출력 자세(조립 좌표 → 출력 좌표), 덮어쓸 공정값
const PARTS = {
  Lid: { name: '뚜껑 (뒤집어서)', flip: true },
  Body: { name: '통' },
  Shelf: { name: '격판' },
  Cover: { name: '바닥 커버', plate: 2 },
  Keys: { name: '버튼 캡', plate: 2 },
};
// 인서트 둘레가 버티도록 벽 4겹, 채움 20%, 서포트 없음(설계가 서포트 없이 나오게 되어 있다)
export const PRINT = { wall_loops: '4', sparse_infill_density: '20%', enable_support: '0' };

// meshes: { Lid: {pos, idx}, … } (조립 좌표). 반환: { bytes: Uint8Array, plates: [[{key, name, x, y, w, d, h}]] }
export function bambu3mf(meshes) {
  const items = [];
  for (const [key, spec] of Object.entries(PARTS)) {
    const me = meshes[key]; if (!me) continue;
    const pos = Float64Array.from(me.pos);
    if (spec.flip) for (let i = 0; i < pos.length; i += 3) { pos[i + 1] = -pos[i + 1]; pos[i + 2] = -pos[i + 2]; }   // X축 180° 회전(감김 방향 유지)
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[i + k]); hi[k] = Math.max(hi[k], pos[i + k]); }
    // 메시 원점 = 바닥면 가운데(Bambu 가 저장하는 방식)
    const c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]];
    for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) pos[i + k] -= c[k];
    items.push({ key, name: spec.name, plate: spec.plate ?? 1, pos, idx: me.idx, w: hi[0] - lo[0], d: hi[1] - lo[1], h: hi[2] - lo[2] });
  }
  // 플레이트 배치: 지정 플레이트부터 Y 로 쌓고, 넘치면 다음 플레이트
  const plates = [];
  for (const it of items) {
    if (it.w > BED - 2 * GAP || it.d > BED - 2 * GAP) throw new Error(`${it.name} 가 베드(${BED}mm)보다 큼: ${it.w.toFixed(1)}×${it.d.toFixed(1)}`);
    let p = it.plate - 1;
    while (plates[p] && plates[p].reduce((s, o) => s + o.d + GAP, 0) + it.d > BED - 2 * GAP) p++;
    (plates[p] ??= []).push(it);
  }
  const placed = plates.map((pl, pi) => {   // 플레이트 안에서 위아래 가운데 정렬
    const total = pl.reduce((s, o) => s + o.d, 0) + GAP * (pl.length - 1);
    let y = (BED + total) / 2;
    return pl.map(o => { y -= o.d; const r = { ...o, x: pi * PLATE_STRIDE + BED / 2, y: y + o.d / 2 }; y -= GAP; return r; });
  }).filter(pl => pl.length);

  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const uuid = n => `00000000-61cb-4c03-9d28-80fed5${String(n).padStart(6, '0')}`;
  const NS = 'xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06"';
  const num = v => +v.toFixed(5);
  const files = [], all = placed.flat();
  all.forEach((o, i) => {   // 메시 id = 2i+1(object_i.model 안), 감싸는 객체 id = 2i+2
    const v = [], t = [];
    for (let k = 0; k < o.pos.length; k += 3) v.push(`<vertex x="${num(o.pos[k])}" y="${num(o.pos[k + 1])}" z="${num(o.pos[k + 2])}"/>`);
    for (let k = 0; k < o.idx.length; k += 3) t.push(`<triangle v1="${o.idx[k]}" v2="${o.idx[k + 1]}" v3="${o.idx[k + 2]}"/>`);
    files.push([`3D/Objects/object_${i + 1}.model`, `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" ${NS} requiredextensions="p">\n <metadata name="BambuStudio:3mfVersion">1</metadata>\n <resources>\n  <object id="${2 * i + 1}" p:UUID="${uuid(100 + i)}" type="model">\n   <mesh>\n    <vertices>\n${v.join('\n')}\n    </vertices>\n    <triangles>\n${t.join('\n')}\n    </triangles>\n   </mesh>\n  </object>\n </resources>\n <build/>\n</model>\n`]);
  });
  files.push(['3D/3dmodel.model', `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" ${NS} requiredextensions="p">
 <metadata name="Application">BambuStudio-02.00.00.00</metadata>
 <metadata name="BambuStudio:3mfVersion">1</metadata>
 <metadata name="Title">C6L 버튼 케이스</metadata>
 <resources>
${all.map((o, i) => `  <object id="${2 * i + 2}" p:UUID="${uuid(200 + i)}" type="model">
   <components>
    <component p:path="/3D/Objects/object_${i + 1}.model" objectid="${2 * i + 1}" p:UUID="${uuid(300 + i)}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>
   </components>
  </object>`).join('\n')}
 </resources>
 <build p:UUID="${uuid(1)}">
${all.map((o, i) => `  <item objectid="${2 * i + 2}" p:UUID="${uuid(400 + i)}" transform="1 0 0 0 1 0 0 0 1 ${num(o.x)} ${num(o.y)} 0" printable="1"/>`).join('\n')}
 </build>
</model>
`]);
  files.push(['3D/_rels/3dmodel.model.rels', `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${all.map((o, i) => ` <Relationship Target="/3D/Objects/object_${i + 1}.model" Id="rel-${i + 1}" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>`).join('\n')}
</Relationships>
`]);
  let iid = 0;
  files.push(['Metadata/model_settings.config', `<?xml version="1.0" encoding="UTF-8"?>
<config>
${all.map((o, i) => `  <object id="${2 * i + 2}">
    <metadata key="name" value="${esc(o.name)}"/>
    <metadata key="extruder" value="1"/>
${Object.entries(PRINT).map(([k, v]) => `    <metadata key="${k}" value="${v}"/>`).join('\n')}
    <part id="${2 * i + 1}" subtype="normal_part">
      <metadata key="name" value="${esc(o.name)}"/>
      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>
    </part>
  </object>`).join('\n')}
${placed.map((pl, pi) => `  <plate>
    <metadata key="plater_id" value="${pi + 1}"/>
    <metadata key="plater_name" value="${pi ? '바닥 커버' : '케이스'}"/>
    <metadata key="locked" value="false"/>
${pl.map(o => `    <model_instance>
      <metadata key="object_id" value="${2 * all.indexOf(o) + 2}"/>
      <metadata key="instance_id" value="0"/>
      <metadata key="identify_id" value="${++iid * 100}"/>
    </model_instance>`).join('\n')}
  </plate>`).join('\n')}
</config>
`]);
  files.push(['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
 <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
 <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
 <Default Extension="png" ContentType="image/png"/>
 <Default Extension="gcode" ContentType="text/x.gcode"/>
</Types>
`]);
  files.push(['_rels/.rels', `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
 <Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>
`]);
  return { bytes: zipStore(files), plates: placed.map(pl => pl.map(({ key, name, x, y, w, d, h }) => ({ key, name, x, y, w, d, h }))) };
}

// 압축 없는(STORE) zip — 3MF 는 zip 이면 되고, 메시 몇 MB 라 압축 없이도 충분
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function zipStore(files) {
  const enc = new TextEncoder(), parts = [], central = [];
  let off = 0;
  for (const [name, text] of files) {
    const nb = enc.encode(name), data = enc.encode(text), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);   // UTF-8 이름
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nb.length, true);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
    parts.push(new Uint8Array(h.buffer), nb, data); central.push(new Uint8Array(c.buffer), nb);
    off += 30 + nb.length + data.length;
  }
  const cs = central.reduce((s, a) => s + a.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
  const all = [...parts, ...central, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((s, a) => s + a.length, 0));
  let p = 0; for (const a of all) { out.set(a, p); p += a.length; }
  return out;
}
