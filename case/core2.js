// 2조각 설계안(2026-11-24) — 4조각 설계(core.js)는 그대로 두고 따로 둔다. 파라미터 → 배치(L) → 검사 → CSG 트리. DOM 없음.
// 스토퍼는 자동 배치 또는 직접(S1~S8 좌표), 옆 자석 2개는 좌표를 받아 가장 가까운 벽에 붙인다(2026-11-24).
// 부품: Top(뚜껑 + 벽 한 덩어리, C6L·버튼 PCB 를 밑에 매단다, 뒤집어 출력) / Bottom(바닥판 + 낮은 벽, 배터리를 위에서 넣는다) / Keys(출력 캡일 때).
// 격판이 없다. 두 조각은 자석 4개(네 귀퉁이, 옆 2개는 선택 — 배터리가 걸려 기본 없음)로 붙는다.
// 전원(2026-11-24): 4조각처럼 윗조각 뚜껑 밑에 매단 받침벽에 USB-C 단자를 세우고(보조배터리 케이블을 옆으로 꽂음), 뚜껑에 미니 슬라이드 스위치 — 둘 다 평면도에서 드래그.
// 격판이 없으므로 윗조각에서 내려온 스토퍼 기둥이 배터리 윗면 바로 위(STOP_GAP)에서 멈춰, 배터리가 떠도 C6L·PCB 에 닿지 않게 막는다.
// 18650 설계(2026-11-25, index3.html — P.PWR = 1): 보조배터리·USB-C 단자를 빼고 아랫조각 바닥에 18650 1구 홀더를 둘레 턱으로 잡는다. 위치·방향·안쪽 크기는 직접.
//   홀더가 C6L·PCB 밑이면 그 위로 쌓고(안쪽이 높아짐), 옆이면 안쪽 높이 = 홀더 높이 + HOLD_TOP. 스토퍼는 셀 축 위 2곳(전자부와 겹치면 뺌).
// 리튬폴리머 설계(2026-11-25, index4.html — P.PWR = 2): 5V 리튬폴리머 팩(39×30.5×14, 5V 출력)을 18650 홀더 자리(HOLD_*)에 두고, 버튼은 직접 만드는 6×6 택트 PCB(TP_*, 약 36×15)를
//   C6L 옆에 길게 단다. C6L·택트 PCB 를 나란히, 그 아래(+X)에 팩 — 길고 좁게. 평면도는 세로로(안테나가 위) 그린다.
// 끼움 결합(2026-11-25, JOIN 1 — 모든 설계): 자석·기둥 대신 아랫조각 턱(벽 안쪽 절반)의 일부를 걸쇠(SNAP_H 높이, 양옆 틈으로 떨어짐)로 올리고,
//   걸쇠 바깥면의 둥근 돌기가 윗조각 벽 안쪽 홈에 걸린다. 걸쇠는 안쪽으로 휘므로 그 뒤가 비어 있는 벽 자리에만 자동으로 둔다.
// 외부 충전 단자(2026-11-25, EXT_ON — 모든 설계): 아랫조각 벽에 패널형 USB-C. 플랜지(20.5×7.2×1.5)는 벽 바깥면의 홈에 EXT_REC 만큼 묻혀 튀어나오지 않고, 몸통은 벽 구멍으로. 벽 안쪽 기둥 2개의 M2 인서트에 바깥에서 볼트로 조인다.
// 좌표·트리 노드는 core.js 와 같다(X 길이, Y 깊이, Z 위, 바닥판 윗면 앞-왼쪽 안쪽 모서리 = 원점).
import { DEFS as DEFS4, C6L, PCB, USBC, M3_CLEAR, box, cyl, add, sub, and, rbox, vcyl, rect, overlap, sq } from './core.js';
export { C6L, PCB, USBC };

const RIB_R = 1.5;   // 배터리 누름 리브 끝 반지름(core.js 와 같은 값)
const SLD_PLATE_T = 0.45, SLD_DEPTH = 7.8, SKIN = 0.6, USBW_RIB = 6, USBW_RIB_T = 3;   // core.js 와 같은 값(스위치 고정판 두께·단자 깊이·인서트 위 뚜껑 두께, 받침벽 뒤 리브)
const USB_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];   // USBW_DIR → 커넥터 면에서 플러그 쪽 방향
const USBM_EAR = 7, USBM_EAR_T = 3, USBM_EAR_IN = M3_CLEAR / 2 + 1.8;   // 분리 받침 양옆 귀(최소 폭·두께·M3 볼트 구멍 중심 ~ 귀 끝)
const STOP_MAX = 8, STOP_XY = [[57.8, 58.6], [121.8, 10.6], [121.8, 34.6], [121.8, 58.6], [89.8, 10.6], [89.8, 58.6], [57.8, 10.6], [25.8, 10.6]];
const HOLD_RAIL_T = 1.6, HOLD_WIRE = 8, HOLD_UNDER = 3, HOLD_TOP = 1, CELL_D = 18.6, CELL_L = 65;   // 홀더 둘레 턱 두께·턱 양끝 선 자리 폭, 옆에 둘 때 전자부 밑 선 자리·셀 위 뚜껑 틈, 18650 셀(그림용)
const CAP_CUT = 0.6, EXT_CLR = 0.2;   // 캡 턱 홈 깊이 / 충전 단자 플랜지 홈 둘레 틈   // 캡 턱 홈이 뚜껑 밑으로 내려오는 깊이(캡 눌림 0.25 + 여유)
const SNAP_MAX = 8, SNAP_SLIT = 0.8, SNAP_CLR = 0.3, SNAP_GAP = 0.1;   // 걸쇠 양옆 틈, 윗조각 홈 양옆·바깥 틈
const SMA_THREAD = 6.35;   // SMA 나사(1/4"-36) 바깥지름
const cl = (v, a, b) => Math.min(Math.max(v, a), b);
const D4 = Object.fromEntries(DEFS4.map(d => [d[1], d]));
// core.js 항목을 그대로 쓰거나 {자리: 값} 만 바꿔 쓴다(0 그룹, 2 라벨, 3 min, 4 max, 7 기본값)
const re = (k, patch = {}) => Object.assign([...D4[k]], patch);
const g = (grp, ...ks) => ks.map(k => re(k, { 0: grp }));

export const DEFS = [
  ...g('케이스', 'WALL', 'LID_T', 'FLOOR', 'R_OUT', 'TOP_R', 'BOT_R', 'CLR'),
  ['케이스', 'SEAM_MODE', '이음선 높이', 0, 2, 1, '', 0, [[0, '직접 — 아랫조각 높이(SEAM_H)'], [1, '반반 — 윗조각:아랫조각 = 1:1'], [2, '안테나 중심 — 이음선이 SMA 중심을 지나 C6L 을 위에서 곧게 넣음']]],   // 2026-11-25 사용자
  ['케이스', 'SEAM_H', '아랫조각 높이 (바깥 밑면 ~ 이음선)', 4, 30, 0.5, 'mm', 10],
  ['케이스', 'LIP_H', '이음 턱 높이 (아랫조각 벽 안쪽 절반이 올라와 윗조각에 끼움, 0 = 없음)', 0, 4, 0.5, 'mm', 2],
  re('FIT', { 0: '케이스', 2: '이음 턱 틈(한 면)' }),
  re('NOTCH_R', { 0: '케이스', 2: '이음선 손가락 홈 반지름 (앞 −Y 벽 가운데)' }),
  ...g('배터리', 'BAT_L', 'BAT_W', 'BAT_T'),
  re('BAT_GAP', { 0: '배터리', 2: '배터리 윗면 ~ C6L·PCB 가장 낮은 곳' }),
  ...g('배터리', 'CABLE_BAY', 'EXTRA_Y'),
  re('RIB_PRESS', { 0: '배터리', 2: '배터리 누름 리브 조임 (아랫조각 앞·뒤 벽, 0 = 없음)' }),
  ...g('배터리', 'CHG_W', 'CHG_H', 'CHG_R', 'CHG_X', 'CHG_DZ'),
  ['바닥 배터리', 'BOX_L', '안쪽 길이 X (보조배터리가 없으니 직접)', 60, 250, 0.5, 'mm', 130],
  ['바닥 배터리', 'BOX_W', '안쪽 깊이 Y', 40, 150, 0.5, 'mm', 82],
  ['바닥 배터리', 'HOLD_X', '홀더·팩 중심 X (드래그)', 0, 250, 0.5, 'mm', 106],
  ['바닥 배터리', 'HOLD_Y', '홀더 중심 Y', 0, 150, 0.5, 'mm', 41],
  ['바닥 배터리', 'HOLD_ROT', '홀더·팩 방향', 0, 1, 1, '', 1, [[0, 'X 방향(가로)'], [1, 'Y 방향(세로)']]],
  ['바닥 배터리', 'HOLD_L', '홀더·팩 길이 (선 나오는 쪽 사이)', 20, 100, 0.5, 'mm', 77],
  ['바닥 배터리', 'HOLD_W', '홀더·팩 폭', 10, 60, 0.5, 'mm', 21],
  ['바닥 배터리', 'HOLD_H', '홀더·팩 높이 (바닥 ~ 윗면)', 5, 30, 0.5, 'mm', 20.5],
  ['바닥 배터리', 'HOLD_RAIL', '아랫조각 둘레 턱 높이 (0 = 없음, 테이프만)', 0, 15, 0.5, 'mm', 5],
  // 2026-11-25 사용자가 고른 기성 3버튼 모듈(35×15.2, 높이 7, M3 구멍 Ø3.5 가 짧은 변 가운데) — 버튼 1·3 만 쓴다. 택트 간격·줄 위치·구멍 거리는 사진 비례 추정
  ['택트 PCB', 'TP_L', '택트 PCB 길이', 20, 80, 0.1, 'mm', 35],
  ['택트 PCB', 'TP_W', '택트 PCB 폭', 10, 30, 0.1, 'mm', 15.2],
  ['택트 PCB', 'TP_N', '6×6 택트 개수 (한 줄)', 1, 3, 1, '개', 3],
  ['택트 PCB', 'TP_P', '택트 간격 (사진 추정 — 실측해 넣을 것)', 6.5, 25, 0.1, 'mm', 7.3],
  ['택트 PCB', 'TP_KY', '택트 줄 중심 ~ 긴 변 (위쪽, 사진 추정)', 3, 27, 0.1, 'mm', 5],
  ['택트 PCB', 'TP_HI', 'M3 구멍 중심 ~ 짧은 변 (폭 가운데, 2개, 사진 추정)', 2.5, 10, 0.1, 'mm', 3.3],
  ['바닥 배터리', 'HOLD_CLR', '홀더·팩 ~ 턱 틈(한 면)', 0, 1, 0.05, 'mm', 0.3],
  ['배터리 스토퍼', 'STOP_USE', '스토퍼', 0, 2, 1, '', 0, [[0, '자동 — 배터리가 C6L·PCB 밑일 때만(필요할 때만)'], [1, '항상'], [2, '없음']]],   // 2026-11-25 사용자: 필요 없으면 없애고 직접 고르게
  ['배터리 스토퍼', 'STOP_D', '스토퍼 기둥 지름 (윗조각 → 배터리 윗면)', 3, 12, 0.5, 'mm', 6],
  ['배터리 스토퍼', 'STOP_GAP', '스토퍼 끝 높이 — 배터리(팩·셀) 윗면에서 (+ 띄움, − 누름)', -3, 15, 0.05, 'mm', 0.2],   // 2026-11-25 사용자: 범위를 넓혀 높이를 맞춤
  ['배터리 스토퍼', 'STOP_MODE', '스토퍼 배치', 0, 1, 1, '', 1, [[0, '자동 — C6L·PCB 를 피해 격자에서'], [1, '직접 — 평면도 드래그·숫자']]],
  ['배터리 스토퍼', 'STOP_N', '스토퍼 개수', 1, STOP_MAX, 1, '개', 4],
  ...STOP_XY.flatMap(([x, y], i) => [['배터리 스토퍼', `S${i + 1}_X`, `스토퍼 ${i + 1} X`, 0, 250, 0.5, 'mm', x], ['배터리 스토퍼', `S${i + 1}_Y`, `스토퍼 ${i + 1} Y`, 0, 150, 0.5, 'mm', y]]),
  ['결합', 'JOIN', '두 조각 결합', 0, 1, 1, '', 0, [[0, '자석 — 네 귀퉁이 기둥(옆 2개 선택)'], [1, '끼움(스냅) — 아랫조각 걸쇠가 윗조각 벽 홈에 걸림, 자석·볼트 없음']]],
  ['결합', 'SNAP_H', '걸쇠 높이 (이음선 위로, 길수록 부드럽게 휨)', 5, 16, 0.5, 'mm', 9],
  ['결합', 'SNAP_W', '걸쇠 폭', 4, 20, 0.5, 'mm', 8],
  ['결합', 'SNAP_HOOK', '걸쇠 돌기 높이 (클수록 단단히 걸림)', 0.2, 1.2, 0.05, 'mm', 0.6],
  ['결합', 'SNAP_MODE', '걸쇠 배치', 0, 1, 1, '', 0, [[0, '자동 — 뒤가 비어 있는 벽 자리에'], [1, '직접 — 평면도에서 드래그(가까운 벽에 붙음)']]],
  ['결합', 'SNAP_N', '긴 벽마다 걸쇠 수 (자동, 짧은 벽은 1개)', 1, 3, 1, '개', 2],
  ['결합', 'SNAP_CNT', '걸쇠 개수 (직접)', 1, SNAP_MAX, 1, '개', 6],
  ...Array.from({ length: SNAP_MAX }, (_, i) => [['결합', `J${i + 1}_X`, `걸쇠 ${i + 1} X (가까운 벽에 붙음, 드래그)`, 0, 250, 0.5, 'mm', 0], ['결합', `J${i + 1}_Y`, `걸쇠 ${i + 1} Y`, 0, 150, 0.5, 'mm', 0]]).flat(),
  ['외부 충전 단자', 'EXT_ON', '아랫조각 벽 충전 단자', 0, 1, 1, '', 0, [[0, '없음'], [1, '패널형 USB-C — 플랜지 바깥, 안쪽 M2 인서트 기둥 2개']]],
  ['외부 충전 단자', 'EXT_WALL', '붙일 벽', 0, 3, 1, '', 1, [[0, '−Y 앞 (세로 그림 왼쪽)'], [1, '+Y 뒤 (세로 그림 오른쪽)'], [2, '−X 안테나 쪽 (세로 그림 위)'], [3, '+X (세로 그림 아래)']]],
  ['외부 충전 단자', 'EXT_A', '벽을 따라 중심 위치 (앞·뒤 벽은 X, 옆 벽은 Y, 드래그)', 0, 250, 0.5, 'mm', 63.5],
  ['외부 충전 단자', 'EXT_Z', '중심 높이 (바닥판 윗면에서)', -2, 30, 0.1, 'mm', 4.5],
  ['외부 충전 단자', 'EXT_W', '벽 구멍 폭 (USB-C 몸통 9 + 틈)', 5, 20, 0.1, 'mm', 9.8],
  ['외부 충전 단자', 'EXT_H', '벽 구멍 높이 (몸통 3.6 + 틈)', 2, 12, 0.1, 'mm', 4.4],
  ['외부 충전 단자', 'EXT_R', '벽 구멍 모서리 R', 0, 4, 0.1, 'mm', 1.8],
  ['외부 충전 단자', 'EXT_HP', '플랜지 볼트 간격 (0 = 볼트 없이 접착)', 0, 30, 0.5, 'mm', 16],
  ['외부 충전 단자', 'EXT_FW', '플랜지 폭 (2026-11-25 실측)', 8, 40, 0.1, 'mm', 20.5],
  ['외부 충전 단자', 'EXT_FH', '플랜지 높이', 3, 20, 0.1, 'mm', 7.2],
  ['외부 충전 단자', 'EXT_FT', '플랜지 두께', 0.3, 4, 0.1, 'mm', 1.5],
  ['외부 충전 단자', 'EXT_REC', '플랜지 묻힘 깊이 (벽 바깥면 홈, = 두께면 면이 맞음)', 0, 3, 0.1, 'mm', 1.5],
  re('COL_D', { 0: '자석', 2: '자석 기둥 지름' }),
  ...g('자석', 'MAG_D', 'MAG_T'),
  ['자석', 'MAG_SIDE', '옆 자석', 0, 2, 2, '', 0, [[0, '없음 — 귀퉁이 4개만'], [2, '옆 2개 더 (6개, 배터리 넣을 때 걸릴 수 있음)']]],
  // 옆 자석 1 은 올려 준 값(y 16)이면 C6L 과 겹쳐 C6L 위(+Y)로 옮겼다
  ...[[4.75, 49], [143.35, 16]].flatMap(([x, y], i) => [['자석', `MAG${i + 1}_X`, `옆 자석 ${i + 1} X (가까운 벽에 붙음, 드래그)`, 0, 250, 0.5, 'mm', x], ['자석', `MAG${i + 1}_Y`, `옆 자석 ${i + 1} Y`, 0, 150, 0.5, 'mm', y]]),
  re('C6L_Y'),
  ...g('C6L', 'OLED_WX', 'OLED_WY', 'MASK_T', 'MASK_SLOPE', 'UBTN_D', 'SMA_FROM_FRONT', 'SMA_HOLE_D', 'ANT_D', 'SMA_WALL',
    'ANT_LORA_L', 'ANT_WIFI_L', 'ANT_FOLD', 'PIN_D', 'PIN_LEN', 'PIN_TAP', 'GROVE_CLR'),
  re('PLUG_L', { 2: 'C6L USB-C 옆(+Y) 플러그 자리(ㄱ자 기준)' }),
  ['USB-C 전원', 'USB_MODE', '보조배터리 → C6L 전원 경로', 2, 3, 1, '', 3, [[3, '윗조각 뚜껑 밑에 세운 USB-C 단자 — 보조배터리 케이블을 옆으로 꽂음'], [2, '단자 없음 — 보조배터리 케이블을 C6L 에 바로']]],
  ['USB-C 전원', 'USBW_CX', '단자 위치 X (커넥터 면 중심, 드래그)', 0, 250, 0.5, 'mm', 126],
  ['USB-C 전원', 'USBW_CY', '단자 위치 Y', 0, 150, 0.5, 'mm', 34.6],
  ['USB-C 전원', 'USBW_DIR', '꽂는 쪽(플러그가 놓이는 방향)', 0, 3, 1, '', 0, [[0, '+X (오른쪽)'], [1, '−X (왼쪽)'], [2, '+Y (뒤)'], [3, '−Y (앞)']]],
  ['USB-C 전원', 'USBC_PLUG', '커넥터 앞 플러그 자리 길이(플러그+케이블 꺾임)', 10, 40, 0.5, 'mm', 20],
  ...g('USB-C 전원', 'USBW_T', 'USBC_SLOT_W', 'USBC_SLOT_T'),
  ['USB-C 전원', 'USBM_PITCH', '받침 귀 앞뒤 M3 볼트 간격(귀마다 2개, 넓힐수록 귀가 뒤로 길어짐)', 5, 30, 0.1, 'mm', 7.5],
  ...g('전원 스위치', 'SLD_L', 'SLD_W', 'SLD_X', 'SLD_Y'),
  ['전원 스위치', 'SLD_ROT', '스위치 방향 (창·볼트가 놓이는 쪽)', 0, 90, 90, '', 0, [[0, '0° — X 로 길게'], [90, '90° — Y 로 길게']]],
  ...g('전원 스위치', 'SLD_HOLE_P', 'SLD_BL', 'SLD_BW', 'SLD_KNOB'),
  ...g('버튼 PCB', 'PCB_CX', 'PCB_CY', 'PCB_ROT', 'MID_KEY', 'SW_H', 'BTN_HOLE_D', 'BTN_PROUD', 'BTN_CAP', 'CAP_STOP_H', 'CAP_TIP_H',
    'CAP_PROUD', 'CAP_TOP_T', 'CAP_FL_T', 'CAP_FL_W', 'CAP_CLR', 'STEM_D', 'UNDER_PCB', 'STANDOFF_D'),
  re('INS3_HOLE', { 0: '인서트·볼트' }),
  re('INS3S_L', { 0: '인서트·볼트', 2: 'PCB 기둥 M3 인서트 길이' }),
  ...g('인서트·볼트', 'INS2_HOLE', 'INS2_L'),
];
// 2026-11-24 사용자가 정한 기본값(c6l-case-2p.json, 세 번째 파일 — 단자·받침·스위치·스토퍼 6개 배치까지) — 4조각 기본값과 다른 것만
const BASE = { WALL: 3, LID_T: 2.4, FLOOR: 2.4, R_OUT: 2, TOP_R: 2, BOT_R: 2, CLR: 0.3, SEAM_H: 9, LIP_H: 1.5, FIT: 0.25, NOTCH_R: 6,
  BAT_L: 128, BAT_W: 68.6, BAT_T: 10.4, BAT_GAP: 0.3, CABLE_BAY: 10, RIB_PRESS: 0, CHG_W: 0, CHG_H: 6, CHG_R: 1, CHG_DZ: 1.5,
  STOP_D: 7, STOP_N: 6, S1_X: 21.5, S1_Y: 62.5, S2_X: 22, S2_Y: 9, S3_X: 62, S3_Y: 60, S4_X: 62, S4_Y: 9, S5_X: 108, S5_Y: 61.5, S6_X: 101.5, S6_Y: 6,
  MAG_T: 3.5, MAG1_X: 50, MAG1_Y: 4.75, MAG2_X: 102.5, MAG2_Y: 64.45,
  C6L_Y: 26.5, UBTN_D: 3.5, ANT_D: 11, SMA_WALL: 0.8, ANT_FOLD: 0, PIN_D: 4.8, GROVE_CLR: 12, PLUG_L: 5, PCB_CX: 80.5, PCB_CY: 34.6, PCB_ROT: 270,
  SW_H: 7, BTN_PROUD: -1, CAP_PROUD: 0.5, CAP_TOP_T: 3, STANDOFF_D: 7, INS3S_L: 4.2,
  USBW_CX: 123.5, USBW_CY: 31.5, USBW_DIR: 2, USBM_PITCH: 13, USBC_PLUG: 16, USBW_T: 10, USBC_SLOT_W: 10.8, USBC_SLOT_T: 5,   // 단자 Y 23 → 25.5: M3 받침 귀가 앞 자석 기둥·스토퍼 6 을 비키게
  SLD_L: 6.6, SLD_X: 21.5, SLD_Y: 51 };
for (const d of DEFS) if (d[1] in BASE) d[7] = BASE[d[1]];
// 리튬폴리머 설계 기본값(2026-11-25): 팩 39×30.5×14 를 +X 끝에, 택트 PCB 를 C6L 앞(−Y)에 X 로 길게 — 폭 50(자석 기둥·C6L 플러그 자리까지), 6×6 택트 + 출력 캡
// 리튬폴리머 기본값: 사용자가 맞춘 파일(끼움 결합, 안쪽 115×42) + 택트 PCB 는 사진의 3버튼 모듈(TP_* 기본값 35×15.2, 버튼 1·3, 높이 7 = PCB 1.6 + 택트 5.4 — 2026-11-25 사용자).
// PCB_CY 7.9: 폭 15.2 판이 C6L 과 닿지 않게
const MODE = { 2: { SEAM_MODE: 2, SEAM_H: 5.5, BAT_GAP: 0.5, BOX_L: 115, BOX_W: 42, HOLD_X: 90, HOLD_Y: 21, HOLD_ROT: 0, HOLD_L: 43, HOLD_W: 30.5, HOLD_H: 14,
  HOLD_RAIL: 0, HOLD_CLR: 0, STOP_D: 6.5, JOIN: 1, SNAP_HOOK: 0.25, C6L_Y: 27.5, GROVE_CLR: 4,
  SLD_X: 13, SLD_Y: 10, PCB_CX: 46, PCB_CY: 7.9, PCB_ROT: 0, SW_H: 5.4, BTN_HOLE_D: 6, STEM_D: 3.5, BTN_CAP: 1,
  EXT_ON: 1, EXT_WALL: 1, EXT_A: 63.5, EXT_Z: 3.7 } };   // 2026-11-25 사용자: 외부 충전 단자는 오른쪽(+Y) 벽, C6L 과 팩 사이, 아랫조각 — 인서트 기둥이 C6L(밑면 7) 밑을 지나도록 중심 높이 3.7   // 버튼: 사진의 택트 버튼 Ø3.5 → 캡 구멍 3.8·벽 0.85·머리 Ø5.5 → 뚜껑 구멍 Ø6   // 2026-11-25 사용자 c6l-case-lipo.json + 이음선 안테나 중심·걸쇠 돌기 추천값(휨 2.5% 이하)
export const defaults = (pwr = 0) => ({ ...Object.fromEntries(DEFS.map(d => [d[1], d[7]])), ...MODE[pwr], PWR: pwr });

export function layout(P) {
  const H18 = P.PWR > 0, LIPO = P.PWR === 2, BAY = Math.max(P.COL_D, P.CABLE_BAY), W = P.WALL, cr = P.COL_D / 2;
  const L = { pack: H18, lipo: LIPO, pn: LIPO ? '리튬폴리머 팩' : '18650 홀더', ga: LIPO ? '이' : '가', cn: LIPO ? '팩' : '셀', BAY, IX: H18 ? P.BOX_L : P.COL_D + 2 * P.CLR + P.BAT_L + BAY, IY: H18 ? P.BOX_W : P.BAT_W + 2 * P.CLR + P.EXTRA_Y };
  const { IX, IY } = L;
  let axis = null;   // 18650: 셀 축 위 점(f = 0 ~ 1)
  if (H18) {   // 홀더(L.bat) + 둘레 턱(긴 변 2개, 짧은 변은 가운데 HOLD_WIRE 를 비운 4토막 — 선 빠지는 자리). u = 홀더 길이, v = 폭 방향
    const c = [P.HOLD_X, P.HOLD_Y], m = (u0, v0, u1, v1) => P.HOLD_ROT ? [c[0] + v0, c[1] + u0, c[0] + v1, c[1] + u1] : [c[0] + u0, c[1] + v0, c[0] + u1, c[1] + v1];
    const l = P.HOLD_L / 2, w = P.HOLD_W / 2, e = P.HOLD_CLR, t = P.HOLD_RAIL > 0 ? HOLD_RAIL_T : 0, gw = HOLD_WIRE / 2;   // 턱이 없으면 자리 = 팩 + 틈
    L.bat = m(-l, -w, l, w); L.hold = m(-l - e - t, -w - e - t, l + e + t, w + e + t);
    L.rails = P.HOLD_RAIL > 0 ? [m(-l - e - t, -w - e - t, l + e + t, -w - e), m(-l - e - t, w + e, l + e + t, w + e + t),
      ...[-l - e - t, l + e].flatMap(u => [m(u, -w - e, u + t, -gw), m(u, gw, u + t, w + e)])] : [];
    axis = f => { const u = (f - 0.5) * (LIPO ? P.HOLD_L : CELL_L); return P.HOLD_ROT ? [c[0], c[1] + u] : [c[0] + u, c[1]]; };
    L.cell = [axis(0), axis(1)];
  } else L.bat = [P.COL_D + P.CLR, P.CLR, P.COL_D + P.CLR + P.BAT_L, P.CLR + P.BAT_W];
  L.batT = H18 ? P.HOLD_H : P.BAT_T;
  L.PCB_GAP = P.BTN_CAP === 2 ? P.CAP_STOP_H : P.SW_H - P.LID_T - (P.BTN_CAP ? P.CAP_PROUD - P.CAP_TOP_T : P.BTN_PROUD);
  L.swTop = P.BTN_CAP === 2 ? P.CAP_TIP_H : P.SW_H;
  L.cap = P.BTN_CAP === 1 ? { r: P.BTN_HOLE_D / 2 - P.CAP_CLR, rf: P.BTN_HOLE_D / 2 + P.CAP_FL_W, rr: P.BTN_HOLE_D / 2 + P.CAP_FL_W + P.CAP_CLR, rs: P.STEM_D / 2 + 0.15 } : null;
  // 버튼 PCB: ST003(3버튼, 구멍 4개) 또는 리튬폴리머 설계의 직접 만드는 택트 PCB(6×6 택트 TP_N 개를 가운데 줄에, M3 구멍 2개를 짧은 변 가운데)
  const PB = L.pb = LIPO ? { L: P.TP_L, W: P.TP_W, T: PCB.T, SW: 3, KEY_V: P.TP_W - P.TP_KY, HOLES: [[P.TP_HI, P.TP_W / 2], [P.TP_L - P.TP_HI, P.TP_W / 2]],
      KEYS: Array.from({ length: P.TP_N }, (_, i) => P.TP_L / 2 + (i - (P.TP_N - 1) / 2) * P.TP_P) }
    : { ...PCB, SW: 6, KEY_V: PCB.W - PCB.KEY_FROM_TOP, HOLES: [PCB.HX, PCB.L - PCB.HX].flatMap(u => [PCB.HY, PCB.W - PCB.HY].map(v => [u, v])) };
  const a = P.PCB_ROT * Math.PI / 180, ca = Math.round(Math.cos(a)), sa = Math.round(Math.sin(a)), pc = [P.PCB_CX, P.PCB_CY];
  const tr = (u, v) => [pc[0] + (u - PB.L / 2) * ca - (v - PB.W / 2) * sa, pc[1] + (u - PB.L / 2) * sa + (v - PB.W / 2) * ca];
  const hx = (ca ? PB.L : PB.W) / 2, hy = (ca ? PB.W : PB.L) / 2;
  L.pcb = [pc[0] - hx, pc[1] - hy, pc[0] + hx, pc[1] + hy];
  const cy = P.C6L_Y, cy0 = cy - C6L.W / 2, gx = C6L.L;
  L.c6lZone = [0, cy0, gx + P.GROVE_CLR, cy0 + C6L.W];
  L.elec = Math.max(C6L.T, L.PCB_GAP + PB.T + P.UNDER_PCB);    // 뚜껑 밑 ~ C6L·PCB(리드 포함) 가장 낮은 곳
  // 홀더·팩 자체가 전자부(C6L+Grove 자리·PCB) 밑이면 그 위로 쌓는다. 낮은 둘레 턱만 걸치면 쌓지 않고 전자부 밑을 턱 위로만 띄운다
  // (2026-11-25 사용자: 턱이 Grove 자리와 0.5mm 겹쳐 케이스가 9mm 높아지고 팩 위가 비었음 — 비어 있으면 낮춰 팩에 맞춘다)
  const elecR = [[`C6L(+Grove 자리)`, L.c6lZone], [LIPO ? '택트 PCB' : '버튼 PCB', L.pcb]];
  L.underBy = H18 ? elecR.filter(([, r]) => overlap(r, L.bat)).map(([n]) => n) : [];
  L.under = L.underBy.length > 0;
  const railUnder = H18 && !L.under && P.HOLD_RAIL > 0 && elecR.some(([, r]) => overlap(r, L.hold));
  L.ZB = H18 && !L.under ? Math.max(HOLD_UNDER, railUnder ? P.HOLD_RAIL + 1 : 0, P.HOLD_H + HOLD_TOP - L.elec) : L.batT + P.BAT_GAP;   // C6L·PCB 가장 낮은 곳
  L.IH = L.ZB + L.elec;                                         // 안쪽 높이(바닥판 윗면 ~ 뚜껑 밑면)
  // 케이스 높이는 안의 부품으로만 정한다(2026-11-25 사용자: 안테나 구멍 때문에 아랫조각 높이가 전체 높이를 정하던 것을 없앰).
  // 안테나 구멍이 이음선에 걸리면 두 조각에 나눠 판다(아래 smaSplit)
  if (H18) L.flatIH = Math.max(HOLD_UNDER + L.elec, P.HOLD_H + HOLD_TOP);   // 옆에 둘 때의 안쪽 높이(안내용)
  const zs0 = P.SEAM_MODE === 2 ? L.IH - P.SMA_FROM_FRONT : P.SEAM_MODE ? (L.IH + P.LID_T + P.FLOOR) / 2 - P.FLOOR : P.SEAM_H - P.FLOOR;   // 반반: 바깥 높이의 절반 / 안테나: SMA 중심
  L.ZS = Math.min(Math.max(zs0, 1), L.IH - P.LIP_H - 3);   // 이음선 높이(바닥판 윗면에서)
  L.zStop = Math.min(L.batT + P.STOP_GAP, L.IH - 0.5);          // 스토퍼 끝(뚜껑 밑 0.5 보다 짧아지지 않게)
  // 안테나 구멍(SMA 중심 = 뚜껑 밑에서 SMA_FROM_FRONT)이 아랫조각 턱 위 0.5 안으로 내려오면 두 조각에 나눠 판다
  L.smaZ = L.IH - P.SMA_FROM_FRONT; L.smaR = Math.max(P.ANT_D, P.SMA_HOLE_D) / 2;
  L.smaSplit = L.smaZ - L.smaR < L.ZS + P.LIP_H + 0.5;
  L.stopLen = L.IH - L.zStop;
  if (P.CHG_W > 0 && !H18) { const xc = IX + W - P.CHG_X, z1 = P.BAT_T / 2 + P.CHG_DZ + P.CHG_H / 2; L.chg = { x0: xc - P.CHG_W / 2, x1: xc + P.CHG_W / 2, z0: z1 - P.CHG_H, z1, r: Math.min(P.CHG_R, P.CHG_W / 2, P.CHG_H / 2) }; }
  L.cols = P.JOIN ? [] : [[cr, cr], [IX - cr, cr], [IX - cr, IY - cr], [cr, IY - cr]];   // 끼움 결합이면 자석 기둥 없음
  // 옆 자석 2개: 가장 가까운 벽에 붙인다(기둥 중심 = 벽에서 cr)
  const onWall = ([x, y]) => { x = cl(x, cr, IX - cr); y = cl(y, cr, IY - cr);
    const d = [x - cr, IX - cr - x, y - cr, IY - cr - y], i = d.indexOf(Math.min(...d));
    return [i === 0 ? cr : i === 1 ? IX - cr : x, i === 2 ? cr : i === 3 ? IY - cr : y]; };
  L.side = P.MAG_SIDE && !P.JOIN ? [1, 2] : [];
  L.side = L.side.map(i => onWall([P[`MAG${i}_X`], P[`MAG${i}_Y`]]));
  L.mags = [...L.cols, ...L.side];
  L.ribs = P.RIB_PRESS > 0 && !H18 ? [0.25, 0.75].flatMap(f => [
    [L.bat[0] + P.BAT_L * f, L.bat[1] + P.RIB_PRESS - RIB_R, -1],
    [L.bat[0] + P.BAT_L * f, L.bat[3] - P.RIB_PRESS + RIB_R, IY + 1]]) : [];
  // C6L: SMA 끝을 −X 벽에 붙인다(4조각과 같음)
  Object.assign(L, { c6l: [0, cy0, gx, cy0 + C6L.W], grove_x: gx,
    sma: [-1, 1].map(s => [cy + s * C6L.SMA_DX, L.IH - P.SMA_FROM_FRONT]),
    pins: [-1, 1].map(s => [gx - C6L.LEGO, cy + s * C6L.LEGO_DX]),
    oled: [gx - C6L.OLED, cy], ubtn: [gx - C6L.UBTN, cy] });
  // 윗조각이 한 덩어리라 C6L 은 SMA 를 −X 벽 구멍에 비스듬히 꽂고 Grove 쪽을 들어 레고 핀(PIN_LEN)에 끼운다 — SMA 축이 이만큼 기운다
  L.tilt = Math.atan2(P.PIN_LEN, L.pins[0][0]);
  L.smaNeed = SMA_THREAD * Math.cos(L.tilt) + Math.min(P.SMA_WALL, P.WALL) * Math.sin(L.tilt);   // 기운 SMA 가 구멍(벽 남은 두께)을 지나는 데 필요한 지름
  L.maskOff = Math.max(P.LID_T - P.MASK_T, 0) / Math.tan(P.MASK_SLOPE * Math.PI / 180);
  L.keysAll = PB.KEYS.map(k => tr(k, PB.KEY_V));
  L.keys = L.keysAll.filter((_, i) => i !== 1 || P.MID_KEY || (LIPO && PB.KEYS.length !== 3));   // 버튼 3개면 가운데(2번)는 MID_KEY 로 — 기본 1·3 만
  L.stand = PB.HOLES.map(([u, v]) => tr(u, v));
  L.pcbHdr = tr(PB.L / 2, PB.W - 1.6);
  // C6L 자체 USB-C(+Y 긴 면, Grove 끝에서 20.3) — 보조배터리 케이블 플러그 자리
  L.c6lUsb = [gx - C6L.USB, cy0 + C6L.W];
  L.plug = [L.c6lUsb[0] - 6, cy0 + C6L.W, L.c6lUsb[0] + 6, cy0 + C6L.W + P.PLUG_L];
  // 세운 USB-C(USB_MODE 3): 뚜껑 밑에 매단 받침벽(f = 커넥터 면 중심)에 커넥터를 90° 로 세운다 — 4조각 mode 3 과 같은 모양.
  // d = 커넥터 면에서 플러그 쪽, ax = 플랜지 긴 방향. 받침벽은 C6L·PCB 가장 낮은 곳(ZB)까지 내려오고 커넥터는 ZB~IH 가운데
  // 분리 받침(2026-11-24, 사용자 결정): 커넥터를 책상에서 받침(Mount)에 먼저 붙이고(옆 M2 인서트), 받침 윗면 양옆 귀를
  // 뚜껑 밑 기둥 4개(귀마다 2개, 높이 hp, 스위치 기둥과 같은 식)의 M3 인서트에 세로 볼트로 단다(2026-11-24 사용자: 볼트 4개) — 윗조각을 뒤집어 놓으면 위에서 곧게 조인다. 커넥터는 수평
  if (P.USB_MODE === 3 && !H18) {
    const f = [P.USBW_CX, P.USBW_CY], d = USB_DIRS[P.USBW_DIR] ?? USB_DIRS[0], ax = [Math.abs(d[1]), Math.abs(d[0])], bt = P.USBW_T, h = USBC.FL / 2 + 1;
    const sp = (a, b, t0, t1) => { const q = [[a, t0], [b, t1]].map(([s, t]) => [f[0] + d[0] * s + ax[0] * t, f[1] + d[1] * s + ax[1] * t]);
      return [Math.min(q[0][0], q[1][0]), Math.min(q[0][1], q[1][1]), Math.max(q[0][0], q[1][0]), Math.max(q[0][1], q[1][1])]; };
    const zc = (L.ZB + L.IH) / 2, at = (s, t) => [f[0] + d[0] * s + ax[0] * t, f[1] + d[1] * s + ax[1] * t, zc];
    const back = -USBC.FT - bt, hp = Math.max(0, P.INS3S_L + 0.3 + SKIN - P.LID_T), bd = P.INS3_HOLE + 3.2, E = Math.max(USBM_EAR, bd);   // 받침은 M3 인서트(2026-11-24 사용자: M2 인서트는 약함)
    const eL = Math.max(bt, P.USBM_PITCH + 2 * USBM_EAR_IN), e0 = -USBC.FT - eL;   // 귀 길이: 앞뒤 볼트 간격 + 양 끝 USBM_EAR_IN
    L.usbw = { f, d, zc, z0: L.ZB, top: L.IH - hp, hp, bd,
      flange: sp(-USBC.FT, 0, -USBC.FL / 2, USBC.FL / 2), bracket: sp(back, -USBC.FT, -h, h),
      ribs: [[-h, -h + USBW_RIB_T], [h - USBW_RIB_T, h]].map(t => sp(back - USBW_RIB, back + 0.1, ...t)),
      ears: [[-h - E, -h + 0.1], [h - 0.1, h + E]].map(t => sp(e0, -USBC.FT, ...t)),
      screws: [-1, 1].flatMap(k => [-USBC.FT - USBM_EAR_IN, -USBC.FT - USBM_EAR_IN - P.USBM_PITCH].map(sv => at(sv, k * (h + E / 2)).slice(0, 2))),
      foot: sp(Math.min(back - USBW_RIB, e0), -USBC.FT, -h - E, h + E),   // 전체 둘레(평면도 글자 자리). 겹침 검사는 parts(받침벽·리브·귀 각각)
      body: sp(-USBC.FT - USBC.BODY_L, -USBC.FT, -USBC.BODY_W / 2, USBC.BODY_W / 2), slot: sp(back - 1, 0.1, -P.USBC_SLOT_W / 2, P.USBC_SLOT_W / 2),
      plug: sp(0, P.USBC_PLUG, -6, 6),
      ins: [-1, 1].map(k => [at(-USBC.FT + 0.1, k * USBC.HOLE_P / 2), at(-USBC.FT - P.INS2_L - 0.3, k * USBC.HOLE_P / 2)]) };
    L.usbw.parts = [L.usbw.bracket, ...L.usbw.ribs, ...L.usbw.ears];
  }
  // 뚜껑 미니 슬라이드 전원 스위치(4조각과 같음): 고정판이 뚜껑 밑 기둥 2개(높이 h)의 M2 열 인서트에 안쪽에서 볼트로 붙고, 손잡이가 창으로 나온다
  if (P.SLD_L > 0) {
    const [x, y] = [P.SLD_X, P.SLD_Y], R90 = P.SLD_ROT === 90, bd = P.INS2_HOLE + 3.2;   // 90° 면 창·고정판·볼트가 Y 로 길게(2026-11-25)
    const r = (l, w) => R90 ? [x - w / 2, y - l / 2, x + w / 2, y + l / 2] : [x - l / 2, y - w / 2, x + l / 2, y + w / 2];
    const h = Math.max(0, P.INS2_L + 0.3 + SKIN - P.LID_T);
    L.sld = { slot: r(P.SLD_L, P.SLD_W), plate: r(P.SLD_BL, P.SLD_BW), foot: r(Math.max(P.SLD_BL, P.SLD_HOLE_P + bd), Math.max(P.SLD_BW, bd)), bd, h,
      body: r(8.6, 3.5), knob: r(3, 3), holes: [-1, 1].map(k => R90 ? [x, y + k * P.SLD_HOLE_P / 2] : [x + k * P.SLD_HOLE_P / 2, y]), proud: P.SLD_KNOB - h - P.LID_T, low: L.IH - h - SLD_DEPTH };
  }
  // 외부 충전 단자: 벽 좌표(a = 벽을 따라, n = 안쪽 면에서 바깥 +). 몸통은 플랜지(벽 바깥면)에서 안쪽으로 BODY_L, 그 뒤 선 자리 3
  if (P.EXT_ON) {
    const k = P.EXT_WALL, a = P.EXT_A, at = [(a, n) => [a, -n], (a, n) => [a, IY + n], (a, n) => [-n, a], (a, n) => [IX + n, a]][k];
    const r2 = (a0, a1, n0, n1) => { const p = at(a0, n0), q = at(a1, n1); return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])]; };
    const bd = P.INS2_HOLE + 3.2, dep = P.INS2_L + 1, hp = P.EXT_HP / 2, nf = W - P.EXT_REC;   // nf = 플랜지 안쪽 면(벽 홈 바닥)
    L.ext = { k, a, z: P.EXT_Z, at, len: k < 2 ? IX : IY, bd, dep, nf, screws: P.EXT_HP ? [a - hp, a + hp] : [],
      flange: r2(a - P.EXT_FW / 2, a + P.EXT_FW / 2, nf, nf + P.EXT_FT), body: r2(a - USBC.BODY_W / 2, a + USBC.BODY_W / 2, nf - USBC.BODY_L, nf),
      // 겹침 검사 자리: 몸통 + 뒤 선 자리 3 / 인서트 기둥 — 각자 높이까지
      keeps: [[r2(a - USBC.BODY_W / 2, a + USBC.BODY_W / 2, Math.min(nf - USBC.BODY_L - 3, 0), 0), P.EXT_Z + USBC.BODY_T / 2],
        ...(P.EXT_HP ? [[r2(a - hp - bd / 2, a + hp + bd / 2, -dep, 0), P.EXT_Z + bd / 2]] : [])] };
  }
  // 스토퍼: 직접(S1~SN, 안쪽으로 맞춤) 또는 자동(배터리 윗면 4×3 격자 중 C6L(+Grove)·PCB·플러그 자리·자석 기둥과 1mm 이상 떨어진 자리)
  const occ = [L.c6lZone, L.pcb, ...(H18 ? [] : [L.plug]), ...L.mags.map(c => sq(c, P.COL_D)), ...(L.usbw ? [...L.usbw.parts, L.usbw.plug] : []), ...(L.sld ? [L.sld.foot] : [])], s = P.STOP_D + 2, sr = P.STOP_D / 2;
  L.occ = occ;
  // 스토퍼는 배터리가 떠서 전자부에 닿는 것을 막는다 — 자동이면 배터리가 전자부 밑일 때만(보조배터리는 늘 밑)
  L.stopOn = P.STOP_USE === 1 || (!P.STOP_USE && (!H18 || L.under));
  L.stops = !L.stopOn ? [] : H18 ? [0.2, 0.8].map(axis).filter(p => !occ.some(r => overlap(sq(p, s), r)))   // 셀 축 위 2곳
    : P.STOP_MODE ? Array.from({ length: Math.round(cl(P.STOP_N, 1, STOP_MAX)) }, (_, i) => [cl(P[`S${i + 1}_X`], sr, IX - sr), cl(P[`S${i + 1}_Y`], sr, IY - sr)]) : [0.125, 0.375, 0.625, 0.875].flatMap(fx => [0.15, 0.5, 0.85].map(fy => [L.bat[0] + P.BAT_L * fx, L.bat[1] + P.BAT_W * fy]))
    .filter(p => !occ.some(r => overlap(sq(p, s), r)));
  L.outer = [IX + 2 * W, IY + 2 * W, L.IH + P.LID_T + P.FLOOR];
  L.rT = Math.min(P.TOP_R, P.R_OUT - 0.5); L.rB = Math.min(P.BOT_R, P.R_OUT - 0.5);
  L.ri = Math.max(P.R_OUT - W, 0.3);
  // 끼움 걸쇠: 벽(앞·뒤·왼·오른)마다 후보 자리 중 걸쇠가 안쪽으로 휠 자리(벽에서 돌기 + 1mm)가 비어 있는 곳. 긴 벽은 SNAP_N 개, 짧은 벽은 1개
  L.snapH = Math.min(P.SNAP_H, L.IH - 0.8 - L.ZS);   // 걸쇠는 뚜껑 밑 0.8 까지 — 반반 이음선이면 짧아진다
  if (P.JOIN) {
    const w = P.SNAP_W, dep = P.SNAP_HOOK + 1, zt = L.ZS + L.snapH;
    const walls = [{ len: IX, at: (a, n) => [a, -n] }, { len: IX, at: (a, n) => [a, IY + n] }, { len: IY, at: (a, n) => [-n, a] }, { len: IY, at: (a, n) => [IX + n, a] }];
    const box2 = (wl, a0, a1, n0, n1) => { const p = wl.at(a0, n0), q = wl.at(a1, n1); return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])]; };
    const low = [...occ, ...(L.ext ? L.ext.keeps.map(q => q[0]) : []), ...L.stops.map(p => sq(p, P.STOP_D)), ...L.stand.map(p => sq(p, P.STANDOFF_D)), ...L.ribs.map(([x, y]) => sq([x, y], 2 * RIB_R + 2)),
      ...(L.pack ? (Math.max(L.batT, P.HOLD_RAIL) > L.ZS ? [L.hold] : []) : L.batT > L.ZS ? [L.bat] : [])];   // 걸쇠 높이(ZS~zt)를 지나는 것 — 전자부는 높이와 관계없이 피한다
    const bad = (k, a) => { const wl = walls[k], r = box2(wl, a - w / 2 - 1, a + w / 2 + 1, -dep, 0);
      if (a - w / 2 - SNAP_SLIT < L.ri + 1 || a + w / 2 + SNAP_SLIT > wl.len - L.ri - 1 || low.some(o => overlap(o, r))) return true;
      if (k === 0 && (Math.abs(a - IX / 2) < P.NOTCH_R + w / 2 + 1 || (L.chg && a + w / 2 + 1 > L.chg.x0 && a - w / 2 - 1 < L.chg.x1))) return true;   // 앞벽 손가락 홈·충전 구멍
      return k === 2 && L.sma.some(([sy, sz]) => Math.abs(a - sy) < Math.max(P.ANT_D, P.SMA_HOLE_D) / 2 + w / 2 + 1 && sz - P.ANT_D / 2 < zt + 1);   // −X 벽 안테나 구멍
    };
    const long = IX >= IY ? [0, 1] : [2, 3], pt = (k, a) => [[a, 0], [a, IY], [0, a], [IX, a]][k];
    const mk = (k, a, i) => ({ k, a, i, at: walls[k].at, pt: pt(k, a), bad: bad(k, a), foot: box2(walls[k], a - w / 2, a + w / 2, -0.2, W / 2) });
    // 직접(SNAP_MODE 1): J1~JN 점을 가장 가까운 벽으로 붙이고(벽 끝 모서리 R 은 비킴) 그 자리를 검사만 한다
    if (P.SNAP_MODE) L.snaps = Array.from({ length: Math.round(cl(P.SNAP_CNT, 1, SNAP_MAX)) }, (_, i) => {
      const x = P[`J${i + 1}_X`], y = P[`J${i + 1}_Y`], d = [y, IY - y, x, IX - x], k = d.indexOf(Math.min(...d)), m = L.ri + 1 + w / 2 + SNAP_SLIT;
      return mk(k, Math.round(cl(k < 2 ? x : y, m, walls[k].len - m) * 2) / 2, i); });
    else L.snaps = walls.flatMap((wl, k) => {
      const want = long.includes(k) ? P.SNAP_N : 1, fr = long.includes(k) ? [0.25, 0.75, 0.15, 0.85, 0.35, 0.65, 0.5, 0.1, 0.9] : [0.5, 0.35, 0.65, 0.2, 0.8];
      const got = [];
      for (const f of fr) { const a = Math.round(wl.len * f * 2) / 2; if (got.length < want && !bad(k, a) && got.every(b => Math.abs(b - a) > w + 4)) got.push(a); }
      return got.sort((a, b) => a - b).map(a => mk(k, a));
    }).map((q, i) => ({ ...q, i }));
  } else L.snaps = [];
  const std = n => [3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 30, 35, 40].filter(v => v <= n).pop() ?? 3;
  L.bolts = { ext: std(P.EXT_FT + W - P.EXT_REC + P.INS2_L - 0.3), pcb: std(PCB.T + P.INS3S_L - 0.5), c6l: std(0.5 + C6L.T + P.LID_T - 1 - 0.5), usbc: std(USBC.FT + P.INS2_L - 0.3), mount: std(USBM_EAR_T + P.INS3S_L - 0.3), sld: std(SLD_PLATE_T + P.INS2_L - 0.3) };
  return L;
}

const inside = (r, L) => r[0] >= 0 && r[1] >= 0 && r[2] <= L.IX && r[3] <= L.IY;

export function check(P, L) {
  const W = [], err = m => W.push(['error', m]), warn = m => W.push(['warn', m]), info = m => W.push(['info', m]);
  const cols = L.cols.map(c => sq(c, P.COL_D)), side = L.side.map(c => sq(c, P.COL_D));
  if (L.PCB_GAP < 3.5) err(`PCB 가 뚜껑에 너무 붙음(${L.PCB_GAP.toFixed(1)}mm) — 스위치 몸통이 뚜껑에 닿는다. 스위치 높이·돌출을 확인`);
  for (const [n, r] of [['C6L(+Grove)', L.c6lZone], ['버튼 PCB', L.pcb]]) {
    if (!inside(r, L)) err(`${n} 가 안쪽을 벗어남`);
    if ([...cols, ...side].some(c => overlap(c, r))) err(`${n} 가 자석 기둥과 겹침${side.some(c => overlap(c, r)) ? ' — 옆 자석을 옮길 것' : ''}`);
  }
  if (overlap(L.c6lZone, L.pcb)) err('C6L 과 버튼 PCB 가 겹침');
  if (L.pack) {
    if (!inside(L.bat, L)) err(`${L.pn}${L.ga} 안쪽을 벗어남 — 옮기거나 안쪽 크기를 늘릴 것`);
    if ([...cols, ...side].some(c => overlap(c, L.hold))) err(`${L.pn}(둘레 턱 포함)${L.ga} 자석 기둥에 걸림 — 옮길 것`);
    const flat = L.flatIH;
    info(L.under ? `${L.pn}${L.ga} ${L.underBy.join('·')} 밑에 겹쳐 그 위로 쌓음 — 안쪽 높이 ${L.IH.toFixed(1)}mm(옆으로 비키면 ${flat.toFixed(1)}mm)`
      : `${L.pn}${L.ga} C6L·PCB 옆 — 안쪽 높이 ${L.IH.toFixed(1)}mm(${L.IH > P.HOLD_H + HOLD_TOP + 0.01 ? '전자부 기준' : `${L.cn} 윗면 + ${HOLD_TOP}`}, 전자부 밑 ${L.ZB.toFixed(1)}mm 는 선 자리)`);
    info(`${L.pn}: 아랫조각 바닥 둘레 턱(${P.HOLD_RAIL}mm${P.HOLD_RAIL ? `, 짧은 변 가운데 ${HOLD_WIRE}mm 는 선 빠지는 자리` : ' — 없음'})에 끼우고 양면테이프로 붙인다. ${L.lipo ? '팩 빨간선(5V) → 전원 스위치 → Grove 빨간선, 검정선 → Grove 검정선. ' + (L.ext ? '충전은 아랫조각 벽의 외부 충전 단자로(단자 → 팩 충전 입력)' : '충전은 윗조각을 들고 팩의 Type-C 충전 단자에 꽂는다')
      : '홀더 + 선 → 전원 스위치 → Grove 빨간선, − 선 → Grove 검정선. 셀은 윗조각을 들고 빼서 외부 충전기로 충전'}`);
    if (!L.lipo) info('18650 셀 전압(3.0~4.2V)이 Grove 5V 자리(VBUS_5V)로 바로 들어간다 — 셀이 닳았을 때도 C6L 이 도는지 실제로 확인할 것(안 되면 5V 승압 모듈)');
  }
  // 18650·리튬폴리머는 전원이 Grove 라 C6L USB-C 는 케이스를 연 채 PC 로 구울 때만 — 플러그 자리 검사 안 함(2026-11-25 사용자)
  if (!L.pack && (!inside(L.plug, L) || [...cols, ...side].some(c => overlap(c, L.plug)) || overlap(L.plug, L.pcb)))
    err(`C6L USB-C 옆(+Y) 플러그 자리 ${P.PLUG_L}mm 가 막힘 — C6L 을 앞(−Y)으로 옮기거나 PCB·옆 자석을 비킬 것`);
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < P.COL_D;
  L.side.forEach((m, i) => { if (L.cols.some(c => near(c, m))) warn(`옆 자석 ${i + 1} 이 귀퉁이 자석과 붙음 — 자석끼리 너무 가깝다`); });
  if (L.side.length === 2 && near(...L.side)) warn('옆 자석 두 개가 서로 붙음');
  if (side.some(c => overlap(c, L.bat))) warn('옆 자석 기둥이 배터리 자리를 침범 — 배터리가 걸린다');
  else if (side.some(c => overlap(c, [L.bat[0] - 1, L.bat[1] - 1, L.bat[2] + 1, L.bat[3] + 1]))) warn('옆 자석 기둥이 배터리와 1mm 안으로 붙음 — 넣을 때 걸릴 수 있다');
  if (L.side.some(([x, y]) => y < P.COL_D && Math.abs(x - L.IX / 2) < P.NOTCH_R + P.COL_D / 2)) warn('이음선 손가락 홈이 옆 자석 기둥과 겹침');
  if (L.ribs.some(([x, y, wy]) => side.some(c => overlap(c, [x - RIB_R, Math.min(y, wy), x + RIB_R, Math.max(y, wy)])))) warn('배터리 누름 리브가 옆 자석 기둥과 겹침');
  if (L.chg) {
    const { x0, x1, z0 } = L.chg;
    if (x0 < 0 || x1 > L.IX || [...cols, ...side].some(c => overlap(c, [x0, 0, x1, 1]))) err('충전 구멍이 자석 기둥에 걸리거나 앞벽을 벗어남 — 위치(+X 바깥면 거리)를 조정');
    if (L.ribs.some(([x, , wy]) => wy < 0 && x + RIB_R > x0 && x - RIB_R < x1)) err('충전 구멍이 앞벽 배터리 누름 리브와 겹침');
    if (z0 < 0) warn(`충전 구멍 밑변이 배터리 바닥보다 ${(-z0).toFixed(1)}mm 낮음 — 바닥판 가장자리까지 파인다`);
    if (Math.abs(L.IX / 2 - (x0 + x1) / 2) < P.NOTCH_R + (x1 - x0) / 2 + 1) warn('이음선 손가락 홈이 충전 구멍과 붙음');
  }
  if (L.ribs.some(([x, , wy]) => wy < 0 && Math.abs(x - L.IX / 2) < P.NOTCH_R + RIB_R)) warn('이음선 손가락 홈이 앞벽 누름 리브와 겹침');
  if (L.ribs.length && L.ZS <= 3) info('아랫조각 벽이 낮아(3mm 이하) 배터리 누름 리브를 넣지 않음');
  // 스토퍼
  if (!L.stopOn) info(`배터리 스토퍼 없음${P.STOP_USE ? '(직접 끔)' : ` — ${L.pack ? L.pn + L.ga + ' C6L·PCB 옆이라 떠도 닿을 것이 없다' : ''}`}`);
  else if (L.pack ? !L.stops.length : L.stops.length < 3) warn(L.pack ? `${L.cn} 위가 C6L·PCB·스위치로 덮여 스토퍼를 못 둠 — ${L.cn}이 뜨지 않게 ${L.pn}를 옮길 것` : `배터리 스토퍼가 ${L.stops.length}개뿐 — ${P.STOP_MODE ? '개수를 늘릴 것' : 'C6L·PCB 가 배터리 위를 거의 다 덮는다. 스토퍼 지름을 줄이거나 부품을 옮길 것'}`);
  if (L.stopOn && P.STOP_MODE && !L.pack) L.stops.forEach((p, i) => {
    if (L.occ.some(r => overlap(sq(p, P.STOP_D), r))) err(`스토퍼 ${i + 1} 이 C6L(+Grove)·PCB·플러그 자리·자석 기둥·USB-C 단자·전원 스위치와 겹침 — 옮길 것`);
    else if (!(p[0] > L.bat[0] && p[0] < L.bat[2] && p[1] > L.bat[1] && p[1] < L.bat[3])) warn(`스토퍼 ${i + 1} 이 배터리 위가 아님 — 누를 것이 없다`);
  });
  if (L.stopOn && (!L.pack || L.under) && P.STOP_GAP >= P.BAT_GAP) warn(`스토퍼 끝(배터리 위 ${P.STOP_GAP})이 C6L·PCB 밑(배터리 위 ${P.BAT_GAP})보다 낮지 않음 — 배터리가 뜨면 전자부에 먼저 닿는다`);
  if (L.stopOn && P.STOP_GAP < 0) warn(`스토퍼가 배터리를 ${(-P.STOP_GAP).toFixed(2)}mm 누름 — ${P.JOIN ? '걸쇠' : '자석'}가 버티지 못하면 이음선이 뜬다`);
  if (L.stopOn && L.batT + P.STOP_GAP > L.IH - 0.5) warn(`스토퍼 끝 높이가 뚜껑 밑에 닿음 — 0.5mm 짜리 혹만 남는다(배터리 윗면 ~ 뚜껑 밑 ${(L.IH - L.batT).toFixed(1)}mm)`);
  if (L.stopOn) info(`${L.pack ? L.cn : '배터리'} 스토퍼 ${L.stops.length}개: 윗조각 뚜껑 밑에서 ${L.pack ? L.cn : '배터리'} 윗면 ${P.STOP_GAP}mm 위(바닥판 윗면에서 ${L.zStop.toFixed(1)}mm, 길이 ${L.stopLen.toFixed(1)}mm)까지 내려온다${P.STOP_MODE || L.pack ? '' : '(C6L·PCB·플러그 자리를 피해 자동 배치)'}`);
  // 자석·이음
  const colTop = L.IH - L.ZS;
  if (L.mags.length) {
  if (L.ZS < P.MAG_T + 0.2 + 0.5) err(`아랫조각 자석 기둥(${L.ZS.toFixed(1)}mm)이 자석 자리보다 낮음 — 아랫조각 높이를 늘릴 것`);
  if (colTop < P.MAG_T + 0.2 + 1) err('윗조각 자석 기둥이 자석 자리보다 짧음');
  if (P.COL_D < P.MAG_D + 2.4) warn('자석 기둥 벽이 1.2mm 미만 — 자석 자리 주변이 약하다');
  }
  if (!P.SEAM_MODE && P.SEAM_H - P.FLOOR > L.ZS + 0.01) info(`아랫조각 높이는 윗조각 벽이 남도록 ${(L.ZS + P.FLOOR).toFixed(1)}mm 까지 — 그 값으로 맞춤`);
  if (P.LIP_H > 0 && P.WALL / 2 - P.FIT < 0.8) warn(`이음 턱 둘레 윗조각 벽이 ${(P.WALL / 2 - P.FIT).toFixed(1)}mm — 벽 두께를 늘리거나 턱을 없앨 것`);
  if (P.LIP_H === 0) info('이음 턱 없음 — 두 조각이 자석만으로 맞춰진다(옆으로 밀리기 쉽다)');
  if (P.JOIN) {
    const n = L.snaps.length, per = [0, 1, 2, 3].map(k => L.snaps.filter(q => q.k === k).length), rest = P.WALL - P.WALL / 2 - P.SNAP_HOOK - SNAP_GAP;
    if (n < 3 || (per[0] + per[1] > 0 && (!per[0] || !per[1])) || (per[2] + per[3] > 0 && (!per[2] || !per[3]))) warn(`끼움 걸쇠 ${n}개(앞 ${per[0]}·뒤 ${per[1]}·왼 ${per[2]}·오른 ${per[3]}) — 마주 보는 벽에 짝이 없거나 적어 한쪽이 들뜬다. 벽 가까이의 부품을 비키거나 걸쇠 폭을 줄일 것`);
    for (const q of L.snaps) if (q.bad) err(`걸쇠 ${q.i + 1} 자리 뒤(안쪽 ${(P.SNAP_HOOK + 1).toFixed(1)}mm)에 부품·배터리·스토퍼가 있거나 손가락 홈·안테나 구멍·모서리에 걸림 — 걸쇠가 휠 수 없다. 옮길 것`);
    L.snaps.forEach((q, i) => { if (L.snaps.some((o, j) => j < i && o.k === q.k && Math.abs(o.a - q.a) < P.SNAP_W + 2 * SNAP_SLIT + 1)) err(`걸쇠 ${q.i + 1} 이 걸쇠 ${L.snaps.find((o, j) => j < i && o.k === q.k && Math.abs(o.a - q.a) < P.SNAP_W + 2 * SNAP_SLIT + 1).i + 1} 과 붙음 — 떨어뜨릴 것`); });
    if (L.snapH < P.SNAP_H) info(`걸쇠 높이를 뚜껑 밑에 닿지 않게 ${P.SNAP_H} → ${L.snapH.toFixed(1)}mm 로 줄임(이음선 위 공간)`);
    if (L.snapH < 4) err(`걸쇠 자리가 ${L.snapH.toFixed(1)}mm 뿐 — 이음선을 낮출 것(아랫조각 높이)`);
    if (rest < 0.8) warn(`걸쇠 홈 바깥 벽이 ${rest.toFixed(2)}mm — 벽 두께를 늘리거나 돌기를 줄일 것`);
    const t = P.WALL / 2, strain = 1.5 * t * (P.SNAP_HOOK - SNAP_GAP) / L.snapH ** 2;   // 외팔보 끝 처짐 변형률
    if (strain > 0.025) warn(`걸쇠가 끼울 때 ${(strain * 100).toFixed(1)}% 휨 — PLA 는 2.5% 넘으면 부러지기 쉽다. 돌기를 ${(Math.floor((0.025 * L.snapH ** 2 / (1.5 * t) + SNAP_GAP) * 20) / 20).toFixed(2)}mm 이하로 줄이거나 이음선을 낮출 것`);
    info(`두 조각 결합: 끼움 걸쇠 ${n}개(앞 ${per[0]}·뒤 ${per[1]}·왼 ${per[2]}·오른 ${per[3]}, 폭 ${P.SNAP_W}, 이음선 위 ${L.snapH.toFixed(1)}mm, 돌기 ${P.SNAP_HOOK}mm, 휨 ${(strain * 100).toFixed(1)}%) — 아랫조각 턱과 한 덩어리. 위에서 눌러 끼우고, 앞 손가락 홈으로 벌려 연다. 자석·기둥 없음`);
  } else info(`두 조각 결합: 자석 Ø${P.MAG_D}×${P.MAG_T} ${L.mags.length}쌍(네 귀퉁이${L.side.length ? ' + 옆 2곳' : ''}, 극 맞춰 순간접착)${P.LIP_H > 0 ? `, 아랫조각 벽 안쪽 턱 ${P.LIP_H}mm 가 윗조각에 끼워져 위치를 잡는다` : ''}. 손가락 홈(앞)으로 벌린다`);
  // 세운 USB-C 단자·전원 스위치
  const mags = [...cols, ...side], posts = L.stand.map(s => sq(s, P.STANDOFF_D));
  if (L.usbw) {
    const u = L.usbw;
    if (L.IH - L.ZB < USBC.FH + 1) err(`전자부 높이 ${(L.IH - L.ZB).toFixed(1)}mm 가 세운 USB-C 플랜지(${USBC.FH}) + 1 보다 낮음`);
    if (u.parts.some(r => !inside(r, L) || mags.some(c => overlap(c, r)))) err('USB-C 단자 받침벽이 안쪽을 벗어나거나 자석 기둥에 걸림');
    for (const [n, r] of [['C6L(+Grove)', L.c6lZone], ['버튼 PCB', L.pcb], ...posts.map(r => ['PCB 기둥', r]), ['C6L 플러그 자리', L.plug]])
      if (u.parts.some(p => overlap(p, r))) { err(`USB-C 단자 받침벽이 ${n} 와 겹침 — 단자를 드래그해 옮길 것`); break; }
    if (!inside(u.plug, L)) warn(`USB-C 단자 앞 플러그 자리(${P.USBC_PLUG}mm)가 벽에 막힘 — 플러그를 꽂을 수 없다. 벽에서 떨어뜨리거나 꽂는 쪽을 바꿀 것`);
    else for (const [n, r] of [['C6L(+Grove)', L.c6lZone], ['버튼 PCB', L.pcb], ...mags.map(r => ['자석 기둥', r]), ...posts.map(r => ['PCB 기둥', r])])
      if (overlap(u.plug, r)) { warn(`USB-C 단자 앞 플러그 자리가 ${n} 와 겹침 — 플러그가 걸린다`); break; }
    if (P.USBM_PITCH < u.bd) warn(`받침 앞뒤 볼트 간격 ${P.USBM_PITCH}mm 가 뚜껑 밑 기둥 지름(${u.bd.toFixed(1)}) 보다 좁아 기둥이 붙는다 — 인서트 사이 벽이 ${(P.USBM_PITCH - P.INS3_HOLE).toFixed(1)}mm`);
    if (P.USBW_T < P.INS2_L + 1) err(`받침벽 두께 ${P.USBW_T}mm 가 M2 인서트(${P.INS2_L}) + 1 보다 얇음`);
    info(`USB-C 단자 분리 받침: 책상에서 커넥터를 받침에 옆 M2 인서트·M2×${L.bolts.usbc} 로 붙이고, 윗조각을 뒤집어 놓고 뚜껑 밑 기둥(${u.hp.toFixed(1)}mm) M3 인서트에 받침 귀를 M3×${L.bolts.mount} 4개로 위에서 조인다. 보조배터리 케이블을 옆으로 꽂은 뒤 윗조각을 덮는다 — 케이블이 윗조각을 뒤집어 놓을 만큼 길어야 한다. 단자 뒤 VBUS → 전원 스위치 → Grove 빨간선(5V), 단자 GND → Grove 검정선으로 배선(C6L USB-C 는 PC 로 구울 때만)`);
  } else if (!L.pack) info('USB-C 단자 없음 — 보조배터리 케이블을 C6L USB-C 에 바로 꽂는다');
  if (L.sld) {
    const f = L.sld.foot, ol = [L.oled[0] - P.OLED_WX / 2 - L.maskOff, L.oled[1] - P.OLED_WY / 2 - L.maskOff, L.oled[0] + P.OLED_WX / 2 + L.maskOff, L.oled[1] + P.OLED_WY / 2 + L.maskOff];
    if (!inside(f, L) || mags.some(c => overlap(c, f))) err(`전원 스위치가 안쪽을 벗어남${L.mags.length ? '(또는 자석 기둥에 걸림)' : ''} — 옮기거나 방향을 바꿀 것`);
    for (const [n, r] of [['C6L', L.c6l], ['버튼 PCB', L.pcb], ['OLED 창', ol], ['C6L 버튼 구멍', sq(L.ubtn, P.UBTN_D + 2)], ...L.keys.map(k => ['버튼 구멍', sq(k, P.BTN_HOLE_D + 2)]),
      ...posts.map(r => ['PCB 기둥', r]), ...L.pins.map(p => ['레고 핀', sq(p, P.PIN_D)]), ...(L.usbw ? [...L.usbw.parts.map(r => ['USB-C 단자 받침', r]), ['USB-C 플러그 자리', L.usbw.plug]] : [])])
      if (overlap(f, r)) { err(`전원 스위치가 ${n} 와 겹침`); break; }
    if (P.SLD_HOLE_P / 2 - L.sld.bd / 2 < P.SLD_L / 2) err('전원 스위치 인서트 기둥이 창과 겹침 — 볼트 간격을 늘릴 것');
    const zb = !L.pack || overlap(f, L.hold) ? L.batT : 0, what = L.pack ? (zb ? L.cn : '바닥') : '배터리';
    if (L.sld.low < zb + 1) err(`전원 스위치 단자 끝이 ${what} 윗면 위 ${(L.sld.low - zb).toFixed(1)}mm — 납땜·선 자리가 없음`);
    if (L.sld.proud < 1) warn(`전원 스위치 손잡이가 뚜껑 위로 ${L.sld.proud.toFixed(1)}mm 만 나옴 — 손잡이 높이 X 가 더 긴 제품으로`);
    info(`전원 스위치: 고정판이 뚜껑 밑 ${L.sld.h.toFixed(1)}mm 기둥 2개의 M2 열 인서트(${P.INS2_L})에 안쪽에서 M2×${L.bolts.sld} 로 체결, 손잡이는 뚜껑 위 ${L.sld.proud.toFixed(1)}mm. ${L.pack ? (L.lipo ? '팩 빨간선' : '홀더 + 선') : '5V(VBUS)'}만 끊는다`);
  } else info(L.pack ? `전원 스위치 없음 — 끄려면 ${L.lipo ? '팩 선을 뺀다' : '셀을 뺀다'}` : '전원 스위치 없음 — 끄려면 케이블을 뽑거나 보조배터리를 끈다');
  // SMA 구멍: 밑으로 긴 구멍이 이음선 턱을 건드리지 않는지
  const deg = (L.tilt * 180 / Math.PI).toFixed(1);
  if (P.SMA_HOLE_D < L.smaNeed) warn(`SMA 구멍 Ø${P.SMA_HOLE_D} 가 비스듬히(${deg}°) 꽂기에 작음 — Ø${L.smaNeed.toFixed(2)} 이상`);
  const straight = L.smaSplit && L.ZS >= L.smaZ - 0.01;   // 이음선이 SMA 중심 이상이면 윗조각 구멍이 반원 이하 → 위에서 곧게
  if (L.smaSplit) info(`안테나 구멍이 이음선에 걸려 두 조각에 나눠 팜(SMA 중심 ${L.smaZ.toFixed(1)}, 이음선 ${L.ZS.toFixed(1)} — 바닥판 윗면에서). 아랫조각 턱도 그 자리는 비움${straight ? '' : ` — 이음선이 SMA 중심보다 ${(L.smaZ - L.ZS).toFixed(1)}mm 낮아 윗조각 구멍이 반원보다 커서 비스듬히 넣는다`}`);
  if (straight) info('C6L 넣기: 윗조각을 뒤집어 놓고 SMA 두 개를 반원 홈에 위에서 곧게 내려놓은 뒤 레고 핀에 끼운다');
  else info(`C6L 넣기: SMA 두 개를 −X 벽 구멍에 비스듬히(약 ${deg}°) 꽂은 뒤 Grove 쪽을 들어 레고 핀에 끼운다 — 안테나 구멍은 둥근 구멍(Ø${P.SMA_HOLE_D}, 필요 Ø${L.smaNeed.toFixed(2)})`);
  if (2 * C6L.SMA_DX <= P.ANT_D) err('안테나 자리 두 개가 서로 겹침');
  if (C6L.SMA_LEN - P.SMA_WALL < 4) warn(`SMA 나사가 벽 밖으로 ${(C6L.SMA_LEN - P.SMA_WALL).toFixed(1)}mm 만 나옴(4mm 이상 권장)`);
  if (P.SMA_WALL >= P.WALL) warn('안테나 자리 벽이 벽 두께 이상 — 파기 효과 없음');
  // 버튼·캡(4조각과 같은 검사)
  const kr = L.cap ? L.cap.rr : P.BTN_HOLE_D / 2, insTop = L.IH - L.PCB_GAP + P.INS3S_L + 0.5;
  // 캡 턱 홈은 뚜껑 밑으로 CAP_CUT 만 내려와 PCB 기둥 윗면을 살짝 깎는다 — 인서트 구멍까지 닿을 때만 오류(2026-11-25, 3버튼 모듈은 구멍이 택트에 가까움)
  if (L.cap) { const ds = L.keys.flatMap(k => L.stand.map(s => Math.hypot(k[0] - s[0], k[1] - s[1]))), d = Math.min(...ds);
    if (d <= kr + P.INS3_HOLE / 2 + 0.3 && insTop > L.IH - CAP_CUT - 0.2) err(`버튼 캡 턱 홈이 PCB 기둥 인서트에 닿음(거리 ${d.toFixed(1)}) — 버튼 구멍·캡 턱 폭을 줄이거나 인서트를 짧게`);
    else if (d <= kr + P.STANDOFF_D / 2) info(`버튼 캡 턱 홈이 PCB 기둥 윗면을 ${CAP_CUT}mm 깎음 — 캡이 눌릴 자리, 인서트 구멍과는 ${(L.IH - CAP_CUT - insTop).toFixed(1)}mm 떨어짐`); }
  if (!L.cap) for (const k of L.keys) for (const s of L.stand)
    if (Math.hypot(k[0] - s[0], k[1] - s[1]) <= kr + P.STANDOFF_D / 2) { err('버튼 구멍이 PCB 기둥과 겹침'); break; }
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
  if (P.PIN_TAP && (!L.pack || L.under)) {
    if (P.PIN_D - 1 - P.PIN_TAP < 1.2) err(`레고 핀 끝 탭 구멍 벽이 ${((P.PIN_D - 1 - P.PIN_TAP) / 2).toFixed(2)}mm — 0.6mm 미만`);
    if (L.IH - C6L.T - L.zStop < 2.9) warn(`C6L 밑 ~ 스토퍼 끝 ${(L.IH - C6L.T - L.zStop).toFixed(1)}mm — 볼트 머리·와셔(약 2.9)가 배터리에 닿을 수 있음`);
  }
  if (L.lipo) { const k = L.pb.KEYS;
    if (k[0] - 3 < 0 || k[k.length - 1] + 3 > L.pb.L || L.pb.KEY_V - 3 < 0 || L.pb.KEY_V + 3 > L.pb.W) err('택트가 택트 PCB 밖으로 나감 — 간격·줄 위치를 줄이거나 PCB 를 늘릴 것');
    if (k.length > 1 && P.TP_P < 6.5) err('택트끼리 겹침(6×6) — 간격 6.5 이상');
    if (L.pb.HOLES.some(([u]) => k.some(x => Math.abs(x - u) < 3 + 3))) err('택트 PCB M3 구멍(패드 Ø6)이 택트에 닿음 — 구멍을 끝으로 옮기거나 간격을 줄일 것');
    info(`택트 PCB: ${L.pb.L}×${L.pb.W}, 6×6 택트 ${k.length}개(쓰는 버튼 ${L.keysAll.map((_, i) => i + 1).filter(i => L.keys.some(q => q === L.keysAll[i - 1])).join('·')}) 간격 ${P.TP_P}, 줄은 긴 변에서 ${P.TP_KY}, M3 구멍 2개는 짧은 변에서 ${P.TP_HI}·폭 가운데. 택트 높이(PCB~스템 끝) ${P.SW_H}mm — 간격·줄·구멍 위치는 사진 추정이라 실물을 재서 맞출 것`); }
  else info('ST003 모듈: 헤더 핀·POWER LED 가 위로 솟아 뚜껑에 닿는다 — 핀을 빼고 선을 직접 납땜, LED 는 눕힐 것');
  const rim = (r, t) => r > P.WALL && r > t ? r - Math.hypot(r - P.WALL, r - t) : Math.min(P.WALL, t);
  if (rim(L.rT, P.LID_T) < 1.2) warn(`윗면 테두리 R 때문에 윗모서리 벽이 ${rim(L.rT, P.LID_T).toFixed(1)}mm — 1.2 이상 권장`);
  if (rim(L.rB, P.FLOOR) < 1.2) warn(`아랫면 테두리 R 때문에 아랫모서리 벽이 ${rim(L.rB, P.FLOOR).toFixed(1)}mm — 1.2 이상 권장`);
  if (L.ext) { const e = L.ext, wall = ['앞(−Y)', '뒤(+Y)', '−X', '+X'][e.k];
    const fw = P.EXT_FW / 2 + EXT_CLR, fh = P.EXT_FH / 2 + EXT_CLR;   // 벽 바깥 홈(플랜지 + 틈)
    if (P.EXT_REC > P.WALL - 0.8) err(`충전 단자 홈이 깊어 뒤 벽이 ${(P.WALL - P.EXT_REC).toFixed(1)}mm — 0.8 이상 남길 것`);
    if (P.EXT_FT - P.EXT_REC > 0.05) warn(`충전 단자 플랜지가 벽 밖으로 ${(P.EXT_FT - P.EXT_REC).toFixed(1)}mm 튀어나옴 — 묻힘 깊이를 두께만큼`);
    if (P.EXT_FH < P.EXT_H + 1 || P.EXT_FW < P.EXT_W + 1) err('충전 단자 플랜지가 벽 구멍보다 작음');
    if (e.a - fw < L.ri + 0.5 || e.a + fw > e.len - L.ri - 0.5) err(`외부 충전 단자 플랜지(${P.EXT_FW})가 ${wall} 벽 끝 모서리를 넘음 — 벽을 따라 옮길 것`);
    if (e.z + P.EXT_H / 2 > L.ZS - 0.5) err(`외부 충전 단자 구멍 위가 이음선(${L.ZS.toFixed(1)}) 0.5 안 — 아랫조각에 다 들어가게 높이를 낮출 것`);
    else if (e.z + fh > L.ZS - 0.3) err(`충전 단자 플랜지 홈 위가 이음선(${L.ZS.toFixed(1)})에 걸림 — 높이를 ${(L.ZS - 0.3 - fh).toFixed(1)} 이하로`);
    if (e.z - P.EXT_H / 2 < 0) err('외부 충전 단자 구멍이 바닥판까지 내려감 — 높이를 올릴 것');
    if (e.z - fh < -P.FLOOR + L.rB) warn('충전 단자 플랜지 홈 아래가 바닥 모서리 R 에 걸림 — 높이를 올릴 것');
    if (e.k === 0 && Math.abs(e.a - L.IX / 2) < P.NOTCH_R + fw) err('외부 충전 단자가 손가락 홈과 겹침');
    if (e.k === 2 && L.sma.some(([sy, sz]) => Math.abs(e.a - sy) < fw + L.smaR && sz - L.smaR < e.z + fh)) err('외부 충전 단자가 안테나 구멍과 겹침');
    if (P.EXT_HP && P.EXT_HP / 2 - e.bd / 2 < USBC.BODY_W / 2 + 0.3) err('충전 단자 인서트 기둥이 몸통과 겹침 — 볼트 간격을 늘릴 것');
    const hits = [[L.pn ?? '배터리', L.pack ? L.hold : L.bat, 0], ['C6L(+Grove 자리)', L.c6lZone, L.IH - C6L.T], [L.lipo ? '택트 PCB' : '버튼 PCB', L.pcb, L.ZB],
      ...L.stand.map(p => ['PCB 기둥', sq(p, P.STANDOFF_D), L.IH - L.PCB_GAP]), ...(L.sld ? [['전원 스위치', L.sld.foot, L.sld.low]] : []),
      ...L.stops.map(p => ['스토퍼', sq(p, P.STOP_D), L.zStop]), ...L.mags.map(c => ['자석 기둥', sq(c, P.COL_D), -9]), ...(L.usbw ? L.usbw.parts.map(r => ['USB-C 받침', r, L.ZB]) : [])]
      .filter(([, r, zb]) => e.keeps.some(([q, top]) => overlap(q, r) && top > zb));
    if (hits.length) err(`외부 충전 단자(몸통·인서트 기둥·선 자리)가 ${hits.map(h => h[0]).filter((v, i, x) => x.indexOf(v) === i).join('·')} 와 겹침 — 벽을 따라 옮기거나 높이를 바꿀 것`);
    if (L.snaps.some(q => q.k === e.k && Math.abs(q.a - e.a) < P.SNAP_W / 2 + SNAP_SLIT + fw + 0.5)) warn('외부 충전 단자가 같은 벽 걸쇠와 붙음');
    info(`외부 충전 단자: ${wall} 벽(아랫조각)에 패널형 USB-C — 벽 구멍 ${P.EXT_W}×${P.EXT_H}, 플랜지 ${P.EXT_FW}×${P.EXT_FH}×${P.EXT_FT} 는 벽 바깥면 홈(${(2 * fw).toFixed(1)}×${(2 * fh).toFixed(1)}, 깊이 ${P.EXT_REC})에 묻힘. ${P.EXT_HP ? `안쪽 기둥 2개에 M2 인서트(${P.INS2_L})를 안에서 넣고, 바깥에서 M2×${L.bolts.ext} 로 조임(간격 ${P.EXT_HP})` : '볼트 없이 접착'}. 단자 → 팩 충전 입력 선 연결`); }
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
  const column = ([x, y], z0, z1) => {
    const dx = x < IX / 2 ? -cr : cr, dy = y < IY / 2 ? -cr : cr, at = (v, a) => Math.abs(v - a) < 1e-6;
    const ex = at(x, cr) || at(x, IX - cr), ey = at(y, cr) || at(y, IY - cr);   // 붙은 벽(귀퉁이는 둘)
    return and(add(...[[0, 0], ...(ex ? [[dx, 0]] : []), ...(ey ? [[0, dy]] : []), ...(ex && ey ? [[dx, dy]] : [])].map(([ox, oy]) => vcyl([x + ox, y + oy], z0, z1, cr))), cav(z0 - 1, z1 + 1, 0.05));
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
  // 안테나 구멍(SMA 구멍 + 바깥 파기). 이음선에 걸리면(smaSplit) 아랫조각(턱 포함)에도 같은 구멍을 판다
  const smaCuts = [...L.sma.map(([sy, sz]) => cyl([-W - 1, sy, sz], [1, sy, sz], P.SMA_HOLE_D / 2)),
    ...(P.SMA_WALL < W ? L.sma.map(([sy, sz]) => cyl([-W - 1, sy, sz], [-P.SMA_WALL, sy, sz], P.ANT_D / 2)) : [])];
  // 끼움 걸쇠(벽 좌표: a = 벽을 따라, n = 안쪽 면에서 바깥으로). 돌기 = 벽 따라 누운 원기둥(반지름 R), 바깥으로 SNAP_HOOK 만큼 나옴
  const sbox = (q, a0, a1, n0, n1, z0, z1) => { const p = q.at(a0, n0), r = q.at(a1, n1); return box(Math.min(p[0], r[0]), Math.min(p[1], r[1]), z0, Math.max(p[0], r[0]), Math.max(p[1], r[1]), z1); };
  const SH = L.snapH, R = Math.max(P.SNAP_HOOK + 0.4, 1), zh = ZS + SH - R - 0.6, nh = W / 2 + P.SNAP_HOOK - R, sw2 = P.SNAP_W / 2;
  const scyl = (q, a0, a1, r) => cyl([...q.at(a0, nh), zh], [...q.at(a1, nh), zh], r);
  // 외부 충전 단자: 안쪽 인서트 기둥(벽에 붙은 가로 원기둥 + 바닥까지 받침) / 벽 구멍(둥근 모서리, 벽 따라 a·높이 z) + 볼트·인서트 구멍
  const E = L.ext, ebox = (a0, a1, n0, n1, z0, z1) => { const p = E.at(a0, n0), q = E.at(a1, n1); return box(Math.min(p[0], q[0]), Math.min(p[1], q[1]), z0, Math.max(p[0], q[0]), Math.max(p[1], q[1]), z1); };
  const ecyl = (a, n0, n1, z, r) => cyl([...E.at(a, n0), z], [...E.at(a, n1), z], r);
  const extAdd = E ? E.screws.flatMap(a => [ecyl(a, -E.dep, 0.5, E.z, E.bd / 2), ebox(a - E.bd / 2, a + E.bd / 2, -E.dep, 0.5, -0.5, E.z)]) : [];
  const extCut = E ? (() => { const w2 = P.EXT_W / 2, h2 = P.EXT_H / 2, r = Math.min(P.EXT_R, w2, h2), n0 = -E.dep - 1, n1 = W + 1, a = E.a, z = E.z;
    return [ebox(a - w2 + r, a + w2 - r, n0, n1, z - h2, z + h2), ebox(a - w2, a + w2, n0, n1, z - h2 + r, z + h2 - r),
      ...(r > 0 ? [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => ecyl(a + i * (w2 - r), n0, n1, z + j * (h2 - r), r)) : []),
      ...E.screws.flatMap(s => [ecyl(s, -E.dep - 0.1, -E.dep + P.INS2_L + 0.3, z, P.INS2_HOLE / 2), ecyl(s, -E.dep, W + 0.1, z, 1.2)]),
      ...(P.EXT_REC > 0 ? [ebox(a - P.EXT_FW / 2 - EXT_CLR, a + P.EXT_FW / 2 + EXT_CLR, E.nf, W + 1, z - P.EXT_FH / 2 - EXT_CLR, z + P.EXT_FH / 2 + EXT_CLR)] : [])]; })() : [];   // 플랜지 홈
  const fingers = L.snaps.map(q => add(sbox(q, q.a - sw2, q.a + sw2, 0, W / 2, ZS - 0.5, ZS + SH), and(scyl(q, q.a - sw2, q.a + sw2, R), sbox(q, q.a - sw2 - 1, q.a + sw2 + 1, 0, W, zh - R - 1, zh + R + 1))));
  const slits = L.snaps.flatMap(q => [-1, 1].map(s => sbox(q, q.a + s * sw2, q.a + s * (sw2 + SNAP_SLIT), -0.1, W / 2 + 0.1, ZS, ZS + P.LIP_H + 1)));
  const pockets = L.snaps.flatMap(q => [sbox(q, q.a - sw2 - SNAP_CLR, q.a + sw2 + SNAP_CLR, -1, W / 2 + SNAP_GAP, ZS - 1, ZS + SH + SNAP_CLR),
    scyl(q, q.a - sw2 - SNAP_CLR, q.a + sw2 + SNAP_CLR, R + SNAP_GAP)]);

  // Bottom: 바닥판 + 벽(ZS) + 자석 기둥 + 누름 리브(위 2mm 는 가늘게 — 배터리를 위에서 넣을 때 걸리지 않게) + 벽 안쪽 절반이 LIP_H 만큼 올라온 턱
  const bottom = sub(add(sub(slab(-P.FLOOR - 1, ZS), cav(0, ZS + 1)),
      ...L.mags.map(c => column(c, -0.5, ZS)),
      ...(ZS > 3 ? L.ribs.flatMap(([x, y, wy]) => [vcyl([x, y], -0.5, ZS - 2, RIB_R), cyl([x, y, ZS - 2], [x, y, ZS], RIB_R, RIB_R - P.RIB_PRESS),
        box(x - RIB_R, Math.min(y, wy), -0.5, x + RIB_R, Math.max(y, wy), ZS)]) : []),
      ...(L.rails?.length ? [and(add(...L.rails.map(r => rect(r, -0.5, P.HOLD_RAIL))), cav(-1, P.HOLD_RAIL + 1, -(P.FIT + 0.1)))] : []),   // 18650 홀더 둘레 턱(윗조각 턱 홈을 비켜 벽에서 띄움)
      ...(lip ? [sub(cav(ZS - 0.5, ZS + P.LIP_H, W / 2), cav(ZS - 1, ZS + P.LIP_H + 1))] : []), ...fingers, ...extAdd),
    ...L.mags.map(c => magnet(c, false)), ...slits, ...(L.smaSplit ? smaCuts : []), ...extCut, ...cuts);

  // Top: 뚜껑 + 벽(ZS ~ 윗면) 한 덩어리. 뚜껑 밑: 자석 기둥, PCB 기둥, 레고 핀, 배터리 스토퍼
  const g = L.PCB_GAP, pin = P.PIN_D / 2;
  const topPart = sub(add(sub(slab(ZS, top + 1), cav(ZS - 1, IH)),
      ...L.mags.map(c => column(c, ZS, IH + 0.5)),
      ...L.pins.flatMap(([x, y]) => [cyl([x, y, IH - P.PIN_LEN + 0.6], [x, y, IH], pin), cyl([x, y, IH - P.PIN_LEN], [x, y, IH - P.PIN_LEN + 0.6], pin - 0.5, pin)]),
      ...L.stand.map(s => vcyl(s, IH - g, IH + 0.5, P.STANDOFF_D / 2)),
      ...L.stops.map(p => vcyl(p, L.zStop, IH + 0.5, P.STOP_D / 2)),
      ...(L.usbw?.hp > 0 ? L.usbw.screws.map(c => vcyl(c, IH - L.usbw.hp, IH + 0.5, L.usbw.bd / 2)) : []),   // USB-C 받침을 다는 인서트 기둥
      ...(L.sld?.h > 0 ? L.sld.holes.map(h => vcyl(h, IH - L.sld.h, IH + 0.5, L.sld.bd / 2)) : [])),   // 전원 스위치 인서트 기둥
    ...(lip ? [sub(cav(ZS - 1, ZS + P.LIP_H + P.FIT, W / 2 + P.FIT), cav(ZS - 2, ZS + P.LIP_H + 2, -P.FIT))] : []),   // 아랫조각 턱이 들어올 홈
    ...L.mags.map(c => magnet(c, true)), ...pockets,
    // 단자 받침 기둥·스위치 기둥: M2 인서트 구멍(밑에서, 윗면 SKIN 남김). 스위치: 창 + 기둥 인서트 구멍(밑에서, 윗면 SKIN 남김)
    ...(L.usbw ? L.usbw.screws.map(c => vcyl(c, IH - L.usbw.hp - 1, IH - L.usbw.hp + P.INS3S_L + 0.3, P.INS3_HOLE / 2)) : []),
    ...(L.sld ? [rect(L.sld.slot, IH - 1, top + 1), ...L.sld.holes.map(h => vcyl(h, IH - L.sld.h - 1, IH - L.sld.h + P.INS2_L + 0.3, P.INS2_HOLE / 2))] : []),
    ...L.stand.map(s => vcyl(s, IH - g - 1, IH - g + P.INS3S_L + 0.5, P.INS3_HOLE / 2)),
    ...(P.PIN_TAP ? L.pins.map(p => vcyl(p, IH - P.PIN_LEN - 1, top - 1, P.PIN_TAP / 2)) : []),
    box(L.oled[0] - P.OLED_WX / 2, L.oled[1] - P.OLED_WY / 2, IH - 1, L.oled[0] + P.OLED_WX / 2, L.oled[1] + P.OLED_WY / 2, top + 1),
    ...(P.MASK_T < P.LID_T ? [{ t: 'frustum', c: L.oled, z0: IH + P.MASK_T, z1: top + 0.5, w0: [P.OLED_WX, P.OLED_WY],
      off: (top + 0.5 - IH - P.MASK_T) / Math.tan(P.MASK_SLOPE * Math.PI / 180) }] : []),
    vcyl(L.ubtn, IH - 1, top + 1, P.UBTN_D / 2),
    ...L.keys.map(k => vcyl(k, IH - 1, top + 1, P.BTN_HOLE_D / 2)),
    ...(L.cap ? L.keys.map(k => vcyl(k, IH - CAP_CUT, IH + P.CAP_FL_T, L.cap.rr)) : []),
    ...smaCuts,
    ...cuts);

  const c = L.c6l, p = L.pcb, pt = L.pb.T, sw = L.pb.SW, pz = IH - g - pt;
  const refs = {
    REF_battery: L.lipo ? rect(L.bat, 0, P.HOLD_H) : L.pack ? add(rect(L.bat, 0, P.HOLD_H - CELL_D / 2), cyl(...L.cell.map(([x, y]) => [x, y, P.HOLD_H - CELL_D / 2]), CELL_D / 2)) : rect(L.bat, 0, P.BAT_T),
    REF_C6L: add(box(c[0], c[1], IH - C6L.T, c[2], c[3], IH), ...L.sma.map(([sy, sz]) => cyl([c[0], sy, sz], [c[0] - C6L.SMA_LEN, sy, sz], 3.2))),
    REF_buttonPCB: add(rect(p, pz, pz + pt),
      ...L.keysAll.map(([x, y]) => box(x - sw, y - sw, pz + pt, x + sw, y + sw, pz + pt + 3.5)),
      ...L.keysAll.map(k => vcyl(k, pz + pt, pz + pt + L.swTop, P.BTN_CAP === 2 ? 5.5 : P.STEM_D / 2))),
  };
  const fa = P.ANT_FOLD * Math.PI / 180, dir = [-Math.cos(fa), 0, Math.sin(fa)], HUB = 12;
  const ant = ([sy, sz], len) => { const h0 = [-P.SMA_WALL, sy, sz], h1 = [-P.SMA_WALL - HUB, sy, sz];
    return add(cyl(h0, h1, P.ANT_D / 2 - 0.3), cyl(h1, h1.map((v, i) => v + dir[i] * (len - HUB)), 3.5, 2.5)); };
  refs.REF_antLoRa = ant(L.sma[0], P.ANT_LORA_L);
  refs.REF_antWiFi = ant(L.sma[1], P.ANT_WIFI_L);
  if (L.usbw) { const u = L.usbw; refs.REF_usbc = add(rect(u.flange, u.zc - USBC.FH / 2, u.zc + USBC.FH / 2), rect(u.body, u.zc - USBC.BODY_T / 2, u.zc + USBC.BODY_T / 2)); }
  if (E) refs.REF_ext = add(rect(E.flange, E.z - P.EXT_FH / 2, E.z + P.EXT_FH / 2), rect(E.body, E.z - USBC.BODY_T / 2, E.z + USBC.BODY_T / 2));
  if (L.sld) refs.REF_switch = add(rect(L.sld.plate, IH - L.sld.h - SLD_PLATE_T, IH - L.sld.h), rect(L.sld.body, L.sld.low, IH - L.sld.h - SLD_PLATE_T),
    rect(L.sld.knob, IH - L.sld.h, IH - L.sld.h - SLD_PLATE_T + P.SLD_KNOB));
  const bodies = { Top: topPart, Bottom: bottom };
  if (L.usbw) { const u = L.usbw;   // USB-C 분리 받침: 받침벽 + 뒤 리브 + 윗면 양옆 귀. 몸통 구멍·옆 인서트 구멍·귀 볼트 구멍
    bodies.Mount = sub(and(add(rect(u.bracket, u.z0, u.top), ...u.ribs.map(r => rect(r, u.z0, u.top)), ...u.ears.map(r => rect(r, u.top - USBM_EAR_T, u.top))), cav(u.z0 - 1, u.top + 1, -0.2)),
      rect(u.slot, u.zc - P.USBC_SLOT_T / 2, u.zc + P.USBC_SLOT_T / 2), ...u.ins.map(([a, b]) => cyl(a, b, P.INS2_HOLE / 2)),
      ...u.screws.map(c => vcyl(c, u.top - USBM_EAR_T - 1, u.top + 1, M3_CLEAR / 2))); }
  if (L.cap) { const { r, rf, rs } = L.cap;
    bodies.Keys = add(...L.keys.map(k => sub(add(vcyl(k, IH, IH + P.CAP_FL_T, rf), vcyl(k, IH, top + P.CAP_PROUD, r)), vcyl(k, IH - 1, top + P.CAP_PROUD - P.CAP_TOP_T, rs)))); }
  return { L, warn, bodies, refs };
}

export const caseJson = P => { const m = model(P); return { version: 2, design: ['2piece', '18650', 'lipo'][P.PWR] ?? '2piece', params: P, layout: m.L, bodies: m.bodies, refs: m.refs }; };
