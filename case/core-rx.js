// 수신기 케이스(2026-12-17, index5.html) — case-rx/build_case.py(build123d)를 그대로 옮긴 것. 파라미터 → 옆모습·판·검사 → CSG 트리. DOM 없음.
// 라즈베리파이 + RAK5146 USB + LESOWN 8.8" 1920×480 터치. DESK-REMOTE "SK" 옆모습(60° 앞면, 앞면과 직각인 발끝, 뒤로 30° 내려가는 윗면).
// 옆 프레임 2개 + 판 4장(앞(발끝 포함)·바닥·위·뒤)을 M3 볼트로 조립. 판이 만나는 모서리는 R(CORNER_R) 이고 한 판이 호 전체를 갖는다(앞·위 모서리는 앞판이 FRONT_WRAP 만큼 윗면까지 더 감싸 정면에서 이음선이 안 보임) — 판마다 바깥면을 베드에 대고 출력.
// 좌표: X = 폭(앞에서 볼 때 왼→오, 0..W_IN 이 안쪽), Y = 깊이(앞→뒤), Z = 높이. 옆모습 2D 점은 [Y, Z].
// 기본값은 case-rx/params.json 과 같아야 한다(node case/check-rx.mjs 가 비교). 배열 값(보드 구멍·탭·리브 위치)은 아래 상수.
const PI_HOLES = [[23.5, 3.5], [81.5, 3.5], [23.5, 52.5], [81.5, 52.5]];   // HDMI 가 뒤를 보면 USB-A·이더넷은 왼쪽(X 작은 쪽), 구멍은 오른쪽 끝에서 3.5
const RAK_HOLES = [[4, 4], [52, 4], [4, 36], [52, 36]];         // [추정] 실측 전 — 가로로 눕혀(폭 56 · 깊이 40) 보드 선반에 올림
const BUCK_HOLES = [[3, 3], [22, 3], [3, 37], [22, 37]];        // [추정] 실측 전 — 세로로 세움(폭 25·깊이 40)
const TABS_W = { bottom: [0.15, 0.85], rear: [0.2, 0.8], top: [0.2, 0.8], front_s: [22, 114] };   // 판 곧은 구간의 비율(앞판은 s mm)
const RIBS_W = { top: [0.35, 0.65] };   // 긴 리브 자리(판 곧은 구간의 비율). 앞·바닥·뒷판은 꺾인 모서리·레일이 훨씬 단단해 리브를 뺐다(사용자, 2026-12-29)
// 뒷판 팬 자리: 팬 크기, 나사 간격, 두께, 팬 앞 구멍 간격
const FAN = { FAN_W: 40, FAN_PITCH: 32, FAN_T: 10, FAN_GP: 4.2 };
// 단자함: 벽 두께, 단자 판이 끼는 홈 깊이·틈, 선반 나사 통과 구멍(M2.5)
const TB = { TB_WALL: 6, TB_SLOT: 2, TB_FIT: 0.2, DECK_CLR: 2.8 };
// 단자함 마개: 뒷판 창이 함 안쪽보다 넓은 폭(마개가 함 벽·선반 끝에 닿아 뒷판과 같은 면에서 멈춤), 옆 다리 두께·길이·높이, 걸림 돌기 높이·반지름
const CAP = { CAP_LIP: 1.5, CAP_ARM_T: 1.2, CAP_ARM_L: 14, CAP_ARM_H: 10, CAP_BUMP: 0.8, CAP_BUMP_R: 2.5 };
// 위판 안쪽 안테나 자리(리브 두 줄 사이): X 위치, 케이블 타이 구멍 폭·높이(타이 4.8 이하), 블록 길이, 안테나 막대 지름·길이 [추정]
const ANT = { TIE_XS: [60, 120, 180], TIE_W: 5.2, TIE_H: 2.2, TIE_L: 10, ANT_D: 10, ANT_L: 110 };
const KO = { bottom: '바닥판', rear: '뒷판', top: '위판' };
const ARC_N = 10, BED_R = 1, SINK = 0.5;   // 탭·리브를 판 안쪽 면에 SINK 만큼 묻는다 — 면끼리 맞닿기만 하면 합쳐지지 않고 떠 있는 조각이 된다(2026-12-17 발견)
export const BED = 256;   // 뱀부랩 X1C

export const DEFS = [
  ['몸통 옆모습', 'T', '판 두께', 2, 5, 0.1, 'mm', 3],
  ['몸통 옆모습', 'W_IN', '안쪽 폭 (프레임 사이)', 236, 252, 0.5, 'mm', 240],
  ['몸통 옆모습', 'THETA', '앞면 각도 (바닥에서)', 45, 75, 1, '°', 60],
  ['몸통 옆모습', 'KICK_Y', '발끝 깊이', 6, 30, 0.5, 'mm', 14],
  ['몸통 옆모습', 'KICK_ANG', '발끝 각도', 10, 45, 1, '°', 30],
  ['몸통 옆모습', 'FACE_L', '앞면 길이 (발끝 꼭짓점 ~ 위 모서리)', 100, 160, 0.5, 'mm', 122],
  ['몸통 옆모습', 'TOP_L', '윗면 길이', 40, 120, 0.5, 'mm', 69],
  ['몸통 옆모습', 'TOP_ANG', '윗면 기울기 (뒤로 내려감)', 0, 45, 1, '°', 30],
  ['몸통 옆모습', 'CORNER_R', '판이 만나는 모서리 R (바깥)', 3.5, 12, 0.5, 'mm', 6],
  ['몸통 옆모습', 'FRONT_WRAP', '앞판이 위 모서리를 넘어 윗면을 감싸는 길이 (이음선 위치)', 0, 30, 0.5, 'mm', 10],
  ['모니터', 'MON_W', '모니터 폭', 220, 240, 0.1, 'mm', 232],
  ['모니터', 'MON_H', '모니터 높이', 55, 80, 0.1, 'mm', 66.3],
  ['모니터', 'MON_T', '모니터 두께', 8, 20, 0.1, 'mm', 13.8],
  ['모니터', 'MON_BZ_L', '모니터 자체 테두리 왼쪽 (앞에서 볼 때)', 0, 15, 0.1, 'mm', 3.5],   // 시험 조각으로 맞춘 값(사용자, 2026-12-21): 처음 실측 3 · 8 에서 모니터가 0.5 왼쪽으로 가야 맞음 → 3.5 · 7.5
  ['모니터', 'MON_BZ_R', '모니터 자체 테두리 오른쪽', 0, 15, 0.1, 'mm', 7.5],
  ['모니터', 'MON_BZ_TB', '모니터 자체 테두리 위·아래 (각각)', 0, 10, 0.05, 'mm', 4.65],   // 보이는 LCD 높이 57 실측(사용자, 2026-12-21) → (66.3 − 57) / 2
  ['모니터', 'MON_S0', '모니터 아래 끝 (앞면 따라, 발끝 꼭짓점에서)', 15, 60, 0.5, 'mm', 37.5],
  ['모니터', 'MON_FIT', '레일 틈 (모니터 + 틈)', 0, 1.5, 0.05, 'mm', 0.4],
  ['모니터', 'RAIL_W', '레일 벽 두께', 1.2, 4, 0.1, 'mm', 2.4],
  ['모니터', 'LIP_W', '레일 걸림턱 돌출 (허공으로 출력)', 1, 6, 0.1, 'mm', 3],
  ['모니터', 'LIP_T', '레일 걸림턱 두께', 1, 4, 0.1, 'mm', 2],
  ['모니터', 'WIN_M', '화면 창 여유 (LCD 둘레, − 면 케이스가 LCD 가장자리를 덮음)', -2, 3, 0.1, 'mm', 0],
  ['모니터', 'MON_BACK_CLR', '모니터 뒤 플러그 자리 (뒷덮개 열고 꽂음)', 0, 40, 0.5, 'mm', 14.5],
  ['모니터', 'STOP_FIT', '프레임 마개 ~ 모니터 끝 틈 (좌우 흔들림)', 0, 1.5, 0.05, 'mm', 0.1],
  ['점 그릴', 'GRILLE_D', '구멍 지름', 1.5, 5, 0.1, 'mm', 3],
  ['점 그릴', 'GRILLE_P', '구멍 간격', 3, 10, 0.1, 'mm', 6],
  ['점 그릴', 'FRONT_GRILLE_S0', '앞 그릴 시작 s (모니터 아래)', 5, 40, 0.5, 'mm', 17],
  ['점 그릴', 'FRONT_GRILLE_S1', '앞 그릴 끝 s', 5, 40, 0.5, 'mm', 29],
  ['점 그릴', 'REAR_GRILLE_Z0', '뒤 그릴 시작 높이 Z', 10, 100, 0.5, 'mm', 64],
  ['점 그릴', 'REAR_GRILLE_Z1', '뒤 그릴 끝 높이 Z', 10, 100, 0.5, 'mm', 72],
  ['점 그릴', 'GRILLE_X_M', '좌우 여백', 5, 60, 0.5, 'mm', 22],
  ['앞 그릴 가림판', 'SHIELD_GAP', '앞판 안쪽 면 ~ 가림판 (앞판 탭 위로 밀어 넣으려면 탭 높이 + 0.5 이상)', 6, 16, 0.5, 'mm', 11],
  ['앞 그릴 가림판', 'SHIELD_T', '가림판 두께', 1.2, 4, 0.1, 'mm', 2],
  ['앞 그릴 가림판', 'SHIELD_OV', '가림판 아래 끝이 그릴 아래 구멍보다 내려가는 길이 (길면 앞·바닥 이음 보스에 걸림)', 0, 8, 0.5, 'mm', 0.5],
  ['앞 그릴 가림판', 'SHIELD_FIT', '가림판 ~ 홈 틈 (밀어 넣는 여유)', 0.1, 0.6, 0.05, 'mm', 0.2],
  ['프레임·조립', 'FRAME_T', '옆 프레임 두께', 6, 16, 0.5, 'mm', 10],
  ['프레임·조립', 'FRAME_LIP', '프레임이 판 바깥으로 나온 테두리', 0, 5, 0.1, 'mm', 2],
  ['프레임·조립', 'GROOVE', '프레임 홈 깊이 (판 끝이 들어감)', 0.5, 4, 0.1, 'mm', 2],
  ['프레임·조립', 'GROOVE_FIT', '홈 틈 (한 면)', 0, 0.6, 0.05, 'mm', 0.2],
  ['프레임·조립', 'TAB_L', '탭 길이 (판 따라)', 8, 20, 0.5, 'mm', 12],
  ['프레임·조립', 'TAB_H', '탭 높이 (판에서 안쪽으로)', 7, 16, 0.5, 'mm', 10],
  ['프레임·조립', 'TAB_T', '탭 두께 X (인서트 길이 + 여유)', 4, 10, 0.5, 'mm', 5],
  ['프레임·조립', 'GUSSET_L', '탭 거싯 길이 X (0 = 없음)', 0, 20, 0.5, 'mm', 8],
  ['프레임·조립', 'GUSSET_T', '탭 거싯 두께 (탭 양 끝 2장)', 1.2, 4, 0.1, 'mm', 2],
  ['프레임·조립', 'INSERT_HOLE', 'M3 열압입 인서트 구멍', 3.6, 5, 0.05, 'mm', 4.2],
  ['프레임·조립', 'SCREW_CLR', 'M3 볼트 통과 구멍', 3.2, 4, 0.05, 'mm', 3.4],
  ['프레임·조립', 'CBORE_D', '볼트 머리 자리 지름', 5.5, 8, 0.1, 'mm', 6.5],
  ['프레임·조립', 'CBORE_DEPTH', '볼트 머리 자리 깊이', 0, 8, 0.5, 'mm', 4],
  ['보강 리브 (위판)', 'RIB_T', '리브 두께', 1.2, 4, 0.1, 'mm', 2],
  ['보강 리브 (위판)', 'RIB_H', '리브 높이', 3, 12, 0.5, 'mm', 6],
  ['보강 리브 (위판)', 'RIB_KEEP', '리브 ~ 이음 겹침판 여유', 0, 6, 0.5, 'mm', 2],
  ['보드 (바닥판)', 'SO_D', '기둥 지름', 4, 9, 0.5, 'mm', 6],
  ['보드 (바닥판)', 'SO_H', '기둥 높이', 2, 12, 0.5, 'mm', 5],
  ['보드 (바닥판)', 'SO_HOLE', '기둥 구멍 (M2.5 셀프탭)', 1.6, 3, 0.05, 'mm', 2.2],
  ['보드 (바닥판)', 'PI_REAR_GAP', '파이 뒤 끝 ~ 뒷판 안쪽 (파이 뒤 micro HDMI 플러그 자리)', 0, 30, 0.5, 'mm', 10],
  ['보드 (바닥판)', 'PI_X', '파이 왼쪽 끝 X', 0, 200, 0.5, 'mm', 143],
  ['보드 (바닥판)', 'PI_USB_CLR', '파이 왼쪽(USB-A·이더넷) 플러그 여유', 0, 80, 1, 'mm', 60],
  ['보드 (바닥판)', 'PI_W', '파이 폭 X', 60, 100, 0.5, 'mm', 85],
  ['보드 (바닥판)', 'PI_D', '파이 깊이 Y', 40, 70, 0.5, 'mm', 56],
  ['보드 (바닥판)', 'PI_H_ABOVE', '파이 부품 높이 (보드 위)', 5, 40, 0.5, 'mm', 20],
  ['보드 (선반)', 'RAK_X', 'RAK 보드 왼쪽 끝 X', 0, 200, 0.5, 'mm', 17],
  ['보드 (선반)', 'RAK_W', 'RAK 보드 폭 X [추정]', 30, 90, 0.5, 'mm', 56],
  ['보드 (선반)', 'RAK_D', 'RAK 보드 깊이 Y [추정]', 20, 70, 0.5, 'mm', 40],
  ['보드 (선반)', 'RAK_H_ABOVE', 'RAK 부품 높이 [추정]', 3, 30, 0.5, 'mm', 12],
  ['보드 (선반)', 'BUCK_X', '12V→5V 변환기 왼쪽 끝 X', 0, 200, 0.5, 'mm', 78],
  ['보드 (선반)', 'BUCK_W', '변환기 폭 X [추정]', 20, 70, 0.5, 'mm', 25],
  ['보드 (선반)', 'BUCK_D', '변환기 깊이 Y [추정]', 15, 50, 0.5, 'mm', 40],
  ['보드 (선반)', 'BUCK_H_ABOVE', '변환기 부품 높이 [추정]', 3, 30, 0.5, 'mm', 14],
  ['보드 (선반)', 'DECK_T', '선반 두께', 2, 5, 0.1, 'mm', 3],
  ['보드 (선반)', 'DECK_GAP', '선반 보드 뒤 끝 ~ 뒷판 안쪽', 3.5, 20, 0.5, 'mm', 4],
  ['단자함', 'TB_X0', '함 왼쪽 끝 X (벽 바깥)', 14, 180, 0.5, 'mm', 14],
  ['단자함', 'TB_W', '함 안쪽 폭 X', 36, 120, 0.5, 'mm', 49],
  ['단자함', 'TB_H', '함 안쪽 높이 Z', 20, 40, 0.5, 'mm', 28],
  ['단자함', 'TB_DEPTH', '뒷판 바깥면 ~ 단자 판 (플러그가 들어가는 깊이)', 10, 50, 0.5, 'mm', 43],
  ['단자함', 'TB_PT', '단자 판 두께 (단자 너트가 물리게 3 이하)', 1.5, 3, 0.1, 'mm', 2],
  ['단자함', 'CAP_HOLE', '마개 케이블 구멍 폭 [추정]', 4, 12, 0.5, 'mm', 6],
  ['단자 판', 'USBC_X', 'USB-C 중심 X', 10, 230, 0.5, 'mm', 34.5],
  ['단자 판', 'USBC_Z', 'USB-C 중심 높이 Z', 5, 90, 0.5, 'mm', 18],
  ['단자 판', 'USBC_HOLE_W', 'USB-C 구멍 폭', 8, 14, 0.1, 'mm', 9.4],
  ['단자 판', 'USBC_HOLE_H', 'USB-C 구멍 높이', 3, 7, 0.1, 'mm', 3.6],
  ['단자 판', 'USBC_SCREW_PITCH_GUESS', 'USB-C 나사 간격 [추정]', 12, 30, 0.5, 'mm', 20],
  ['단자 판', 'USBC_SCREW_D', 'USB-C 나사 구멍', 2, 4, 0.1, 'mm', 3.2],
  ['단자 판', 'DC_X', '12V DC 잭 중심 X', 10, 230, 0.5, 'mm', 57.5],
  ['단자 판', 'DC_Z', '12V DC 잭 중심 높이 Z', 5, 90, 0.5, 'mm', 18],
  ['단자 판', 'DC_D', 'DC 잭 구멍 지름', 5, 14, 0.1, 'mm', 8.2],
  ['판 겹침·볼트', 'LAP_L', '이음 겹침판 길이 (이음선에서 옆 판 쪽으로)', 8, 25, 0.5, 'mm', 14],
  ['판 겹침·볼트', 'LAP_T', '겹침판 두께', 1.2, 3, 0.1, 'mm', 2],
  ['판 겹침·볼트', 'LAP_FIT', '겹침판 ~ 옆 판 틈', 0, 0.5, 0.05, 'mm', 0.2],
  ['판 겹침·볼트', 'LAP_BOLT_OFF', '볼트 ~ 이음선 거리', 4, 20, 0.5, 'mm', 7],
  ['판 겹침·볼트', 'LAP_BOSS_D', '인서트 보스 지름', 6, 10, 0.5, 'mm', 7],
  ['판 겹침·볼트', 'LAP_BOSS_H', '인서트 보스 높이 (겹침판 위)', 2, 8, 0.5, 'mm', 4],
  ['판 겹침·볼트', 'LAP_CSK_D', '접시머리 자리 지름 (M3)', 5.5, 7.5, 0.1, 'mm', 6.4],
  ['판 겹침·볼트', 'LAP_BOLT_X0', '이음 볼트 X ① (앞·바닥, 뒤·위, 앞·위)', 20, 120, 0.5, 'mm', 80],
  ['판 겹침·볼트', 'LAP_BOLT_X1', '이음 볼트 X ②', 120, 220, 0.5, 'mm', 160],
  ['판 겹침·볼트', 'LAP_RB_X0', '바닥·뒤 이음 볼트 X ①', 20, 220, 0.5, 'mm', 80],
  ['판 겹침·볼트', 'LAP_RB_X1', '바닥·뒤 이음 볼트 X ②', 20, 220, 0.5, 'mm', 160],
  ['뒷판 팬 자리', 'FAN_X', '팬 중심 X', 30, 210, 0.5, 'mm', 201],
  ['뒷판 팬 자리', 'FAN_Z', '팬 중심 높이 Z', 35, 60, 0.5, 'mm', 51],
  ['뒷판 팬 자리', 'FAN_PAD_H', '받침 두께 (팬이 앉는 자리, 인서트 물림 = 뒷판 + 받침)', 2, 6, 0.5, 'mm', 3],
  ['내부 안테나 (FPC)', 'FPCA_L', '안테나 길이 [추정] (0 = 안 씀)', 0, 90, 1, 'mm', 70],
  ['내부 안테나 (FPC)', 'FPCA_W', '안테나 폭 [추정]', 5, 30, 0.5, 'mm', 12],
  ['내부 안테나 (FPC)', 'FPCA_Y', '가운데 Y (앞→뒤)', 20, 118, 0.5, 'mm', 75],
  ['내부 안테나 (FPC)', 'FPCA_Z', '가운데 Z (높이)', 10, 110, 0.5, 'mm', 42],
  ['내부 안테나 (FPC)', 'FPCA_TILT', '기울기 (세로에서, 위 끝이 뒤로 +)', -90, 90, 1, '°', 15],
  ['내부 안테나 (FPC)', 'FPCA_DEPTH', '프레임 안쪽 면 붙임 자리 깊이', 0, 1.5, 0.1, 'mm', 0.6],
];
export const defaults = () => Object.fromEntries(DEFS.map(d => [d[1], d[7]]));
// 브라우저 저장값: 기본값과 다른 것만 둔다(v2). v1 은 값 전체를 저장해서 그 뒤 고친 기본값이 화면에 안 나왔다 → v1 에 남은 옛 기본값(2026-12-29 이전)은 버린다.
const OLD_DEFAULTS = { MON_H: [65], MON_T: [13.5], MON_BZ_L: [3], MON_BZ_R: [8], MON_BZ_TB: [4], MON_S0: [32.5, 34], WIN_M: [0.8], MON_BACK_CLR: [15], STOP_FIT: [0.3], FRONT_GRILLE_S0: [12], FRONT_GRILLE_S1: [24], REAR_GRILLE_Z0: [62], REAR_GRILLE_Z1: [70], SHIELD_GAP: [6], SHIELD_OV: [1.5], SO_H: [4], PI_REAR_GAP: [4], PI_X: [164, 142], PI_USB_CLR: [40], PI_W: [56], PI_D: [85], PI_H_ABOVE: [16], RAK_X: [60, 58, 43], RAK_W: [60, 40], RAK_D: [56], BUCK_X: [8, 15], BUCK_W: [40], BUCK_D: [25], USBC_X: [30, 38], USBC_Z: [24, 43], DC_X: [58, 66], DC_Z: [24, 43], LAP_RB_X0: [124], LAP_RB_X1: [136] };
export const changedOnly = P => { const D = defaults(); return Object.fromEntries(Object.entries(P).filter(([k, v]) => v !== D[k])); };
export const storedParams = (v2, v1) => v2 ?? Object.fromEntries(Object.entries(v1 ?? {}).filter(([k, v]) => !OLD_DEFAULTS[k]?.includes(v)));

const { sin, cos, tan, atan2, hypot, PI: π } = Math;
const rad = d => d * π / 180;
const unit = ([a, b]) => { const l = hypot(a, b); return [a / l, b / l]; };
const box = (x0, y0, z0, x1, y1, z1) => ({ t: 'box', p: [x0, y0, z0, x1, y1, z1] });
const cyl = (a, b, r) => ({ t: 'cyl', a, b, r1: r, r2: r });
const prism = (pts, x0, x1) => ({ t: 'prism', pts, x0, x1 });
const add = (...c) => ({ t: 'add', c }), sub = (...c) => ({ t: 'sub', c }), and = (...c) => ({ t: 'and', c });
const quad = (c, e, n, a, b) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [c[0] + e[0] * a / 2 * i + n[0] * b / 2 * j, c[1] + e[1] * a / 2 * i + n[1] * b / 2 * j]);
const at3 = (x, [y, z]) => [x, y, z];

export const FPCA_CLR = 10;   // 내부 안테나 ~ 금속(모니터·보드) 최소 거리 — 이보다 가까우면 공진이 밀리고 이득이 준다 [추정 기준]
export const PART_NAMES = { Front: '앞판', Shield: '앞 그릴 가림판', Bottom: '바닥판', Top: '위판', Rear: '뒷판', RearMod: '단자 판', Deck: '보드 선반', Cap: '단자함 마개', FrameL: '왼쪽 프레임', FrameR: '오른쪽 프레임' };

export function model(P) {
  const warn = [], W = (t, lv = 'warn') => warn.push([lv, t]);
  const T = P.T, WIN = P.W_IN, R = P.CORNER_R;
  const th = rad(P.THETA), ka = rad(P.KICK_ANG), ta = rad(P.TOP_ANG);
  const U = [cos(th), sin(th)], V = [sin(th), -cos(th)];   // 앞면을 따라 위로 / 앞면에 수직으로 안쪽
  const FOOT = [0, P.KICK_Y * tan(ka)];
  const F = (s, n) => [FOOT[0] + s * U[0] + n * V[0], FOOT[1] + s * U[1] + n * V[1]];   // 앞면 좌표(s 발끝 꼭짓점에서 바깥면 따라, n 안쪽) → [Y, Z]
  const SN = (y, z) => { const dy = y - FOOT[0], dz = z - FOOT[1]; return [dy * U[0] + dz * U[1], dy * V[0] + dz * V[1]]; };

  // 뾰족한 바깥 옆모습(반시계). 꼭짓점 i = OUTER[i], 변 k = OUTER[k] → OUTER[k+1]
  const P2 = F(P.FACE_L, 0), P3 = [P2[0] + P.TOP_L * cos(ta), P2[1] - P.TOP_L * sin(ta)];
  const OUTER = [[P.KICK_Y, 0], [P3[0], 0], P3, P2, FOOT], N = OUTER.length;
  const SEG = { bottom: 0, rear: 1, top: 2, front: 3, kick: 4 };
  const DEPTH = P3[0], HEIGHT = P2[1];
  const nx = i => (i + N) % N;
  for (let i = 0; i < N; i++) {   // 볼록(모든 꺾임이 왼쪽)이어야 판·호 계산이 맞는다
    const [a, b, c] = [OUTER[nx(i - 1)], OUTER[i], OUTER[nx(i + 1)]];
    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) <= 1e-6) W('옆모습이 볼록하지 않음 — 윗면 기울기·길이를 줄일 것 (뒤 위 모서리가 바닥 아래로 내려감)', 'error');
  }
  if (P3[1] < 2 * R + 2 * T) W(`뒷판 높이 ${P3[1].toFixed(1)}mm 가 너무 낮음`, 'error');

  const offsetPoly = (pts, d) => {   // 볼록 반시계 다각형을 안쪽으로 d(뾰족한 모서리)
    const lines = pts.map((p, i) => { const q = pts[nx(i + 1)], [ux, uy] = unit([-(q[1] - p[1]), q[0] - p[0]]); return [[p[0] + ux * d, p[1] + uy * d], [q[0] - p[0], q[1] - p[1]]]; });
    return pts.map((_, i) => {
      const [a, da] = lines[nx(i - 1)], [b, db] = lines[i], den = da[0] * db[1] - da[1] * db[0];
      const t = ((b[0] - a[0]) * db[1] - (b[1] - a[1]) * db[0]) / den;
      return [a[0] + da[0] * t, a[1] + da[1] * t];
    });
  };
  const INNER = offsetPoly(OUTER, T);
  // 모서리마다 호: 중심, 시작·끝 각(들어오는/나가는 변의 바깥 법선). 바깥 R, 안쪽 R−T 가 같은 중심
  const ARCS = OUTER.map((c, i) => {
    const a = OUTER[nx(i - 1)], b = OUTER[nx(i + 1)];
    const d1 = unit([c[0] - a[0], c[1] - a[1]]), d2 = unit([b[0] - c[0], b[1] - c[1]]);
    const n1 = [d1[1], -d1[0]], n2 = [d2[1], -d2[0]];
    const alpha = π - Math.acos(Math.max(-1, Math.min(1, d1[0] * d2[0] + d1[1] * d2[1])));
    const bis = unit([-d1[0] + d2[0], -d1[1] + d2[1]]), dist = R / sin(alpha / 2);
    const a0 = atan2(n1[1], n1[0]); let a1 = atan2(n2[1], n2[0]);
    while (a1 < a0) a1 += 2 * π;
    return [[c[0] + bis[0] * dist, c[1] + bis[1] * dist], a0, a1];
  });
  const RI = Math.max(R - T, 0.3);
  const arcPts = (i, r, t0, t1) => {
    const [ctr, a0, a1] = ARCS[i], k = Math.max(2, Math.floor(ARC_N * Math.abs(t1 - t0)) + 1);
    return Array.from({ length: k }, (_, j) => { const a = a0 + (a1 - a0) * (t0 + (t1 - t0) * j / (k - 1)); return [ctr[0] + r * cos(a), ctr[1] + r * sin(a)]; });
  };
  const rounded = r => OUTER.flatMap((_, i) => arcPts(i, r, 0, 1));
  const INNER_R = rounded(RI);
  const WRAP = P.FRONT_WRAP;
  const edgePt = (i, r, w) => {   // 모서리 i 호가 시작하는 곳에서 들어오는 변을 따라 w 만큼 앞(반지름 r 면)
    const [ctr, a0] = ARCS[i], p = OUTER[nx(i - 1)], d = unit([OUTER[i][0] - p[0], OUTER[i][1] - p[1]]);
    return [ctr[0] + r * cos(a0) - d[0] * w, ctr[1] + r * sin(a0) - d[1] * w];
  };
  // 판은 모두 바깥면을 베드에 대고 뽑는다. R 호를 그대로 쓰면 시작이 거의 수평이라 처지고(사용자 출력물, 2026-12-29), 45° 로 바로 꺾으면 날카로운 선이 보인다(사용자)
  // → 베드에서 BED_R 로 45° 까지 말아 올리고, 이어서 큰 호 하나로 R 호의 끝점에 접한다(꺾임·평면 없음). 모서리마다 베드에 눕는 판: 바닥→뒤, 뒤→위, 앞(위·발끝). 킥→바닥(30°)은 킥이 서서 출력돼 R 호 그대로
  // d: 바깥으로 민 거리 — 프레임 홈·테두리가 같은 곡선을 따라간다
  const bedArc = (i, d = 0) => {
    const [, a0, a1] = ARCS[i], S = a1 - a0, q = π / 4, r = BED_R, out = i === SEG.front, C = OUTER[i];   // out: 베드 면이 모서리에서 나가는 변
    if (i === SEG.bottom || S < 0.9) return arcPts(i, R + d, 0, 1);   // 거의 안 꺾인 모서리는 45° 까지 갈 수 없다
    const o = OUTER[nx(out ? i + 1 : i - 1)], e = unit([C[0] - o[0], C[1] - o[1]]), n = out ? [e[1], -e[0]] : [-e[1], e[0]];   // 베드 면을 따라 모서리 쪽 / 안쪽(베드에서 위)
    const te = R * tan(S / 2), rb = (te * sin(S) - r * (1 - cos(q))) / (cos(q) - cos(S)), s = r * sin(q) + rb * (sin(S) - sin(q)) - te * cos(S);
    const pts = [
      ...Array.from({ length: 5 }, (_, j) => { const f = q * j / 5; return [r * sin(f) - s, r * (1 - cos(f)), f]; }),
      ...Array.from({ length: ARC_N + 1 }, (_, j) => { const f = q + (S - q) * j / ARC_N; return [r * sin(q) + rb * (sin(f) - sin(q)) - s, r * (1 - cos(q)) + rb * (cos(q) - cos(f)), f]; }),
    ].map(([x, z, f]) => [x + d * sin(f), z - d * cos(f)]).map(([x, z]) => [C[0] + x * e[0] + z * n[0], C[1] + x * e[1] + z * n[1]]);
    return out ? pts.reverse() : pts;
  };
  const outline = d => OUTER.flatMap((_, i) => bedArc(i, d));   // 판 바깥면에서 d 만큼 민 몸통 윤곽
  // 판은 끝 모서리 호 전체를 갖고, 다음 판은 그 호가 끝난 곳에서 수직으로 잘려 시작한다. 바깥 bedArc·안쪽 RI. take: 첫 모서리 호 전체 + 들어오는 변 take mm(앞판), give: 끝 모서리 호 앞 give mm 에서 끝(위판)
  const panelPoly = (segs, take = null, give = null) => {
    const side = (r, arc) => [...(take === null ? [arc(segs[0]).at(-1)] : [...(take > 0.01 ? [edgePt(segs[0], r, take)] : []), ...arc(segs[0])]),
      ...segs.flatMap((k, j) => { const c = nx(k + 1); return give !== null && j === segs.length - 1 ? [edgePt(c, r, give)] : arc(c); })];
    return [...side(R, i => bedArc(i)), ...side(RI, i => arcPts(i, RI, 0, 1)).reverse()];
  };
  const inside = (pt, poly, m = 0) => poly.every((p, i) => {
    const q = poly[(i + 1) % poly.length], L = hypot(q[0] - p[0], q[1] - p[1]);
    return L < 1e-9 || ((q[0] - p[0]) * (pt[1] - p[1]) - (q[1] - p[1]) * (pt[0] - p[0])) / L >= m;
  });
  // 변 k 의 안쪽 면: 시작점(뾰족한 안쪽 모서리), 방향, 안쪽 법선, 길이, 두 호 사이 곧은 구간 w0..w1
  const segFrame = k => {
    const a = INNER[k], b = INNER[nx(k + 1)], e = unit([b[0] - a[0], b[1] - a[1]]), L = hypot(b[0] - a[0], b[1] - a[1]);
    const tanOff = i => { const [, a0, a1] = ARCS[i]; return RI / tan((π - (a1 - a0)) / 2); };
    return { a, e, nrm: [-e[1], e[0]], L, w0: tanOff(k), w1: L - tanOff(nx(k + 1)) - (k === SEG.top ? WRAP : 0) };   // 위판 곧은 부분은 앞판이 감싼 만큼 짧다
  };
  const at = (k, w, h = 0) => { const { a, e, nrm } = segFrame(k); return [a[0] + e[0] * w + nrm[0] * h, a[1] + e[1] * w + nrm[1] * h]; };
  const lbox = (k, x0, x1, pt, along, inward) => { const { e, nrm } = segFrame(k); return prism(quad(pt, e, nrm, along, inward), x0, x1); };
  const REAR_IN = P3[0] - T;

  // ---- 모니터 레일(앞판, 앞면 좌표) ----
  const S0 = P.MON_S0, MT = P.MON_T + P.MON_FIT, S1 = S0 + P.MON_H + P.MON_FIT;
  const RW = P.RAIL_W, LW = P.LIP_W, LT = P.LIP_T;
  const railLo = [F(S0 - RW, T - 0.5), F(S0, T - 0.5), F(S0, T + MT), F(S0 + LW, T + MT), F(S0 + LW, T + MT + LT), F(S0 - RW, T + MT + LT)];
  const railHi = [F(S1 + RW, T - 0.5), F(S1, T - 0.5), F(S1, T + MT), F(S1 - LW, T + MT), F(S1 - LW, T + MT + LT), F(S1 + RW, T + MT + LT)];
  for (const [poly, nm] of [[railLo, '아래'], [railHi, '위']]) if (!poly.every(p => inside(p, INNER_R, -0.6))) W(`${nm} 모니터 레일이 몸통 안쪽을 벗어남`);
  const frontSOk = (s, half) => { const { a, w0, w1 } = segFrame(SEG.front), w = SN(...a)[0] - s; return w0 <= w - half && w + half <= w1; };

  // ---- 탭(볼트 자리) ----
  const TL = P.TAB_L, TH = P.TAB_H, TTk = P.TAB_T;
  const TABS = { front: [], bottom: [], rear: [], top: [] };
  for (const name of ['bottom', 'rear', 'top']) {
    const k = SEG[name], { w0, w1 } = segFrame(k);
    for (const f of TABS_W[name]) {
      const w = w0 + (w1 - w0) * f;
      if (w - TL / 2 < w0 || w + TL / 2 > w1) W(`${KO[name]} 탭(w ${w.toFixed(1)})이 둥근 모서리에 걸림`);
      TABS[name].push([k, at(k, w), at(k, w, TH / 2)]);
    }
  }
  for (const s of TABS_W.front_s) {
    // 위 탭은 모서리에 붙여도 된다 — 그 모서리와 윗면 WRAP 까지 앞판 한 몸이다. 탭 끝이 벽 속에 있고(바깥면에서 1mm) 감싼 길이 안이어야 한다
    if (!frontSOk(s, TL / 2) && !(s > S1 && inside(F(s + TL / 2, T - SINK), outline(-1)) && T + TH <= R + WRAP)) W(`앞판 탭(s ${s})이 둥근 모서리에 걸림`);
    if (S0 - RW - 1 < s + TL / 2 && s - TL / 2 < S1 + RW + 1) W(`앞판 탭(s ${s})이 모니터 슬롯과 겹침 — 모니터가 못 들어감`);
    TABS.front.push([SEG.front, F(s, T), F(s, T + TH / 2)]);
  }
  const BOLTS = Object.values(TABS).flatMap(v => v.map(t => t[2]));
  // 거싯: 탭 안쪽 면(상자 가운데 쪽)에서 판을 따라 GUSSET_L 까지 내려가는 삼각 판 2장(탭 양 끝). 가운데는 인서트를 안쪽에서 인두로 박을 자리라 비운다
  const GL = P.GUSSET_L, GT = P.GUSSET_T;
  const gussetWebs = name => GL <= 0 ? [] : TABS[name].flatMap(([k, pf]) => {
    const { e, nrm } = segFrame(k);
    return [[TTk, 1], [WIN - TTk, -1]].flatMap(([xa, sg]) => [-1, 1].map(side => ({ k, xa, sg, c: [pf[0] + e[0] * side * (TL - GT) / 2, pf[1] + e[1] * side * (TL - GT) / 2], e, nrm })));
  });
  const webPt = (w, t, hf, d) => { const x = w.xa + w.sg * (GL * t - 0.5 * (1 - t)), h = -SINK + (TH + SINK) * (1 - t) * hf; return at3(x, [w.c[0] + w.nrm[0] * h + w.e[0] * d, w.c[1] + w.nrm[1] * h + w.e[1] * d]); };
  const tabSolids = name => [...TABS[name].flatMap(([k, pf, pb]) => {
    const { nrm } = segFrame(k), h = (TH - SINK) / 2, ctr = [pf[0] + nrm[0] * h, pf[1] + nrm[1] * h];
    return [[0, TTk], [WIN - TTk, WIN]].map(([x0, x1]) => sub(lbox(k, x0, x1, ctr, TL, TH + SINK), cyl(at3(x0 - 0.1, pb), at3(x1 + 0.1, pb), P.INSERT_HOLE / 2)));
  }), ...gussetWebs(name).map(w => ({ t: 'hull', pts: [[0, 0], [0, 1], [1, 0]].flatMap(([t, hf]) => [-GT / 2, GT / 2].map(d => webPt(w, t, hf, d))) }))];
  if (GL > 0 && TL - 2 * GT < P.INSERT_HOLE + 3) W(`거싯 사이(${(TL - 2 * GT).toFixed(1)}mm)가 좁아 인서트를 박기 어려움`);

  // ---- 단자함 + 보드 ----
  // 단자를 뒷판에서 TB_DEPTH 만큼 안으로 넣어 꽂은 플러그가 뒷판 밖으로 안 나온다(사용자, 2026-12-29). 바닥판의 벽 2장 사이 홈에 단자 판을 위에서 끼우고, 보드 선반이 뚜껑이 되어 판을 눌러 잡는다 — 판만 빼서 너트를 조인다
  const Z_FLOOR = T, PI_Y_REAR = REAR_IN - P.PI_REAR_GAP, { TB_WALL: TW, TB_SLOT: TS, TB_FIT: TF } = TB;
  const tx0 = P.TB_X0, ti0 = tx0 + TW, ti1 = ti0 + P.TB_W, tx1 = ti1 + TW, tzc = Z_FLOOR + P.TB_H, py1 = P3[0] - P.TB_DEPTH, py0 = py1 - P.TB_PT;   // 벽 바깥·안쪽 X, 천장 Z, 단자 판 바깥·안쪽 면 Y
  const zDk = tzc + P.DECK_T, yDk = REAR_IN - P.DECK_GAP, dkS = Math.min(yDk - Math.max(P.RAK_D, P.BUCK_D) - 3, py0 - TF - 3.5), dky0 = dkS - 3.5, dky1 = REAR_IN - 0.2, dkx1 = Math.max(tx1, P.RAK_X + P.RAK_W + 2, P.BUCK_X + P.BUCK_W + 2);   // dkS: 선반 나사 Y(보드 앞)
  const BOARDS = [['파이', P.PI_X, P.PI_W, P.PI_D, P.PI_H_ABOVE, PI_HOLES, 'REF_pi', Z_FLOOR, PI_Y_REAR],
    ['RAK 보드', P.RAK_X, P.RAK_W, P.RAK_D, P.RAK_H_ABOVE, RAK_HOLES, 'REF_rak', zDk, yDk],
    ['12V→5V 변환기', P.BUCK_X, P.BUCK_W, P.BUCK_D, P.BUCK_H_ABOVE, BUCK_HOLES, 'REF_buck', zDk, yDk]];

  // ---- 판 이음 겹침판 + 볼트 2개씩 (사용자, 2026-12-17) ----
  // 판 A 가 이음선 너머로 얇은 판(LAP_T)을 뻗어 옆 판 B 의 안쪽 면에 겹친다 → 틈으로 안이 안 보임. 겹침판 안쪽에 인서트 보스, B 바깥에서 M3 접시머리 볼트.
  // 둥근 윤곽(반지름별 rounded)은 점 순서가 같아 같은 매개변수 u 로 반지름만 바꿔 띠를 만든다
  const RK = P.RIB_KEEP, LT_ = P.LAP_T, LF = P.LAP_FIT, LAPR = 5, LBH = P.LAP_BOSS_H, rTop = RI - LF, rBot = rTop - LT_;
  if (rBot < 0.3) W(`판 모서리 R 이 작아 겹침판이 안 들어감 (안쪽 R ${RI.toFixed(1)} − 틈 − 두께 < 0.3)`, 'error');
  const CR = {}, contour = r => (CR[r] ??= rounded(Math.max(r, 0.2)));
  const NC = contour(RI).length, KA = Math.max(2, Math.floor(ARC_N) + 1), off = c => c * KA;
  const cpt = (C, u) => { const i = Math.floor(u), f = u - i, a = C[((i % NC) + NC) % NC], b = C[(((i + 1) % NC) + NC) % NC]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };
  const segLen = (C, i) => { const a = C[((i % NC) + NC) % NC], b = C[(((i + 1) % NC) + NC) % NC]; return hypot(b[0] - a[0], b[1] - a[1]); };
  const advance = (C, u, len, dir) => {
    for (let g = 0; g < 4 * NC; g++) {
      const i = dir > 0 ? Math.floor(u) : Math.ceil(u) - 1, l = segLen(C, i), rest = dir > 0 ? (i + 1 - u) * l : (u - i) * l;
      if (l < 1e-9) { u = dir > 0 ? i + 1 : i; continue; }
      if (rest >= len) return u + dir * len / l;
      len -= rest; u = dir > 0 ? i + 1 : i;
    }
    return u;
  };
  const subPath = (C, ua, ub) => { const o = [cpt(C, ua)]; for (let j = Math.floor(ua) + 1; j < ub - 1e-9; j++) o.push(cpt(C, j)); o.push(cpt(C, ub)); return o; };
  // 띠 r0..r1. 뿌리 쪽 끝은 안쪽 면을 두께만큼 늦게 시작해 45° 로 깎는다 — 앞판에서 겹침판 뿌리가 폭 2 짜리 수평 턱으로 허공에 떴다
  const band = (r0, r1, uRoot, uTip, dir) => { const ur = advance(contour(r0), uRoot, RI - r0, dir), p = (C, a, b) => dir > 0 ? subPath(C, a, b) : subPath(C, b, a).reverse(); return [...p(contour(r1), uRoot, uTip), ...p(contour(r0), ur, uTip).reverse()]; };
  const wrapU = (() => { const C = contour(RI), i = off(SEG.front) - 1, l = segLen(C, i); return i + Math.max(0, 1 - WRAP / Math.max(l, 1e-9)); })();
  const LX0 = TTk + Math.max(GL, 0) + 1, LX1 = WIN - LX0;
  const SEAMS = [
    { nm: '앞·바닥', A: 'front', B: 'bottom', u: off(0) + KA - 1, dir: 1, xs: [P.LAP_BOLT_X0, P.LAP_BOLT_X1] },
    { nm: '바닥·뒤', A: 'bottom', B: 'rear', u: off(1) + KA - 1, dir: 1, xs: [P.LAP_RB_X0, P.LAP_RB_X1], gap: [tx0 - 0.5, tx1 + 0.5] },   // 단자함 자리는 겹침판을 비운다(함 벽이 대신 막음)
    { nm: '뒤·위', A: 'rear', B: 'top', u: off(2) + KA - 1, dir: 1, xs: [P.LAP_BOLT_X0, P.LAP_BOLT_X1] },
    { nm: '앞·위', A: 'front', B: 'top', u: wrapU, dir: -1, xs: [P.LAP_BOLT_X0, P.LAP_BOLT_X1] }];
  const lapAdd = { front: [], bottom: [], rear: [], top: [] }, lapCut = { front: [], bottom: [], rear: [], top: [] }, topKeep = [];
  const lapPolys = [], lapPts = [], lapBolts = [];
  const csd = (P.LAP_CSK_D - P.SCREW_CLR) / 2;
  if (csd > T - 0.8) W(`접시머리 자리(깊이 ${csd.toFixed(1)}mm)가 판 두께에 비해 깊음`);
  for (const sm of SEAMS) {
    const Ct = contour(rTop), uEnd = advance(Ct, sm.u, P.LAP_L, sm.dir), uRoot = advance(Ct, sm.u, LAPR, -sm.dir);
    const tongue = band(rBot, rTop, uRoot, uEnd, sm.dir), root = band(rTop - 0.3, RI + SINK, advance(Ct, uRoot, SINK, -sm.dir), sm.u, sm.dir);   // 뿌리는 SINK 먼저 시작해야 겹침판 첫머리가 판에서 안 뜬다
    const spans = (sm.gap ? [[LX0, sm.gap[0]], [sm.gap[1], LX1]] : [[LX0, LX1]]).filter(([a, b]) => b - a > 5);
    for (const [a, b] of spans) lapAdd[sm.A].push(prism(tongue, a, b), prism(root, a, b));
    lapPolys.push(tongue, root);
    const ub = advance(Ct, sm.u, P.LAP_BOLT_OFF, sm.dir), Ci = contour(RI), i = Math.floor(ub), a = Ci[((i % NC) + NC) % NC], b = Ci[(((i + 1) % NC) + NC) % NC];
    const tv = unit([b[0] - a[0], b[1] - a[1]]), nrm = [-tv[1], tv[0]], p0 = cpt(Ci, ub), Pn = d => [p0[0] + nrm[0] * d, p0[1] + nrm[1] * d];
    const tip = Pn(LF + LT_ + LBH);
    if (sm.B === 'top') {   // 리브를 비울 자리는 판을 따라 놓는다 — 세계 축 상자로 자르니 기울어진 위판에서 리브 뿌리만 비스듬히 잘려 거의 떠 있었다(2026-12-29)
      const f = segFrame(SEG.top), wh = [...tongue, tip].map(p => { const d = [p[0] - f.a[0], p[1] - f.a[1]]; return [d[0] * f.e[0] + d[1] * f.e[1], d[0] * f.nrm[0] + d[1] * f.nrm[1]]; });
      const [k0, k1, h0, h1] = [Math.min(...wh.map(q => q[0])) - RK, Math.max(...wh.map(q => q[0])) + RK, Math.min(...wh.map(q => q[1])) - RK, Math.max(...wh.map(q => q[1])) + RK];
      topKeep.push(lbox(SEG.top, LX0 - RK, LX1 + RK, at(SEG.top, (k0 + k1) / 2, (h0 + h1) / 2), k1 - k0, h1 - h0));
    }
    for (const x of sm.xs) {
      if (!spans.some(([a, b]) => a <= x - P.LAP_BOSS_D / 2 && x + P.LAP_BOSS_D / 2 <= b)) W(`${sm.nm} 이음 볼트(X ${x})가 겹침판 밖`);
      lapAdd[sm.A].push(cyl(at3(x, Pn(LF + LT_ - 0.5)), at3(x, tip), P.LAP_BOSS_D / 2));
      lapCut[sm.A].push(cyl(at3(x, Pn(LF - 0.2)), at3(x, Pn(LF + LT_ + LBH + 0.2)), P.INSERT_HOLE / 2));
      lapCut[sm.B].push(cyl(at3(x, Pn(-T - 0.5)), at3(x, Pn(LF + 0.1)), P.SCREW_CLR / 2), { t: 'cyl', a: at3(x, Pn(-T - 0.01)), b: at3(x, Pn(-T + csd)), r1: P.LAP_CSK_D / 2, r2: P.SCREW_CLR / 2 });
      lapBolts.push([sm.nm, x, p0, nrm]);
      for (const d of [LF, LF + LT_ + LBH]) for (const dx of [-1, 1]) lapPts.push([sm.nm, x + dx * P.LAP_BOSS_D / 2, Pn(d)]);
    }
    for (const p of tongue) for (const [a, b] of spans) for (const x of [a, (a + b) / 2, b]) lapPts.push([sm.nm, x, p]);
  }

  const RT = P.RIB_T, RH = P.RIB_H, RX0 = TTk + 1.5, RX1 = WIN - TTk - 1.5;

  // ---- 판 ----
  const G_ = P.GROOVE, GF = P.GROOVE_FIT;
  const panelBase = (segs, take, give) => prism(panelPoly(segs, take, give), -G_, WIN + G_);
  const gd = P.GRILLE_D, gp = P.GRILLE_P, rowp = gp * Math.sqrt(3) / 2, cnt = { front: 0, rear: 0, fan: 0 };
  // 가운데에서 좌우 대칭으로 놓는다 — 왼쪽 여백에서 시작하면 줄마다 1~2mm 치우쳤다(사용자, 2026-12-29)
  const grilleXs = row => { const h = WIN / 2 - P.GRILLE_X_M, o = row % 2 ? gp / 2 : 0, xs = []; for (let x = o + gp * Math.floor((h - o) / gp + 1e-9); x >= -h - 1e-6; x -= gp) xs.push(WIN / 2 + x); return xs; };

  // 앞판(+ 발끝). 레일은 안쪽 0..W_IN 만(프레임 홈 밖은 프레임이 막혀 있다)
  const outerP = prism(OUTER, -1, WIN + 1);
  const fParts = [panelBase([SEG.front, SEG.kick], WRAP), and(prism(railLo, 0, WIN), outerP), and(prism(railHi, 0, WIN), outerP), ...tabSolids('front'), ...lapAdd.front];
  const gs0 = P.FRONT_GRILLE_S0, gs1 = P.FRONT_GRILLE_S1;
  // 실측(사용자, 2026-12-21): 모니터 232×66.3×13.8, 자체 테두리 왼 3·오른 8·위아래 4 → LCD 는 좌우 가운데가 아니다. 창(LCD)을 케이스 가운데에 두고 모니터를 옮긴다
  const sc = S0 + P.MON_FIT / 2 + P.MON_H / 2;
  const lcdW = P.MON_W - P.MON_BZ_L - P.MON_BZ_R, lcdH = P.MON_H - 2 * P.MON_BZ_TB;
  if (lcdW < 20 || lcdH < 10) W(`모니터 테두리를 빼면 LCD 가 ${lcdW.toFixed(1)} × ${lcdH.toFixed(1)}mm 뿐`, 'error');
  const MX0 = WIN / 2 - P.MON_BZ_L - lcdW / 2, MX1 = MX0 + P.MON_W;
  const aw = lcdW + 2 * P.WIN_M, ah = lcdH + 2 * P.WIN_M, e2 = T + 0.1;
  const winHull = { t: 'hull', pts: [[aw / 2, ah / 2, T + 0.05], [aw / 2 + e2, ah / 2 + e2, -0.05]].flatMap(([hx, hs, n]) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => at3(WIN / 2 + i * hx, F(sc + j * hs, n)))) };
  const fCuts = [winHull, ...lapCut.front];
  for (let s = gs0, row = 0; s <= gs1 + 1e-6; s += rowp, row++) for (const x of grilleXs(row)) { fCuts.push(cyl(at3(x, F(s, -0.5)), at3(x, F(s, T + 0.5)), gd / 2)); cnt.front++; }
  // 앞 그릴 가림판(사용자, 2026-12-27 "타공 때문에 안이 다 보임"): 앞판 안쪽 면에서 SHIELD_GAP 띄운 판이 그릴 전체를 가린다.
  // 위는 모니터 아래 레일 벽이 막고, 아래는 열어 둬 그릴로 들어온 공기가 판 밑으로 돈다(아래로 비스듬히 보면 바닥판만 보임).
  // 끼움 슬롯(사용자, 2026-12-27 "끼움식 슬롯으로 바꿔줘"): 나사 대신 판 위·아래 끝을 앞판의 홈에 물리고, 오른쪽 프레임을 뗀 채 옆에서 X 로 밀어 넣는다.
  // 프레임을 닫으면 좌우로 못 빠진다. 판이 앞판 탭(높이 TAB_H) 위로 지나가야 해서 띄움 > 탭 높이.
  // 위 홈은 레일 벽에 붙여 폭 전체, 아래 홈은 짧은 덩어리 3개(사이로 공기). 판 끝 뒤 모서리와 홈 윗면을 45° 로 깎아 수평 처마가 없다 → 앞판(앞면이 베드)도 서포트 없이 나온다
  const SG = P.SHIELD_GAP, SF = P.SHIELD_FIT, ST = P.SHIELD_T, shN0 = T + SG, shN1 = shN0 + ST, shS0 = gs0 - gd / 2 - P.SHIELD_OV, shS1 = S0 - RW - SF - 0.3;
  const shK = Math.max(Math.min(ST - 0.4, 1.6), 0.4), shX0 = 0.5, c2 = SF * Math.SQRT2, LIPH = 1.5, HW = 2, gTop = gs1 + gd / 2 + 0.3, gBot = gs0 - gd / 2 - 0.3;   // 판 끝 깎기, 프레임 틈, 홈 입술·벽 두께, 그릴 구멍 가장자리
  const shSN = [[shS0, shN0], [shS1, shN0], [shS1, shN1 - shK], [shS1 - shK, shN1], [shS0 + shK, shN1], [shS0, shN1 - shK]], shPoly = shSN.map(p => F(...p));
  const shield = and(prism(shPoly, shX0, WIN - shX0), prism(contour(RI - 0.3), -1, WIN + 1));
  // 위 홈: 판의 45° 면(s+n = shS1+shN1−shK)을 SF 만큼 띄운 면이 홈 윗면. 앞판에 닿는 발은 그릴 구멍 위에서 시작하고 45° 로 넓어진다
  const kT = shS1 + shN1 - shK + c2, mT = kT - shN1 - SF, fT = Math.max(mT - 2, gTop);
  const holdTop = [[fT, T - SINK], [S0 - RW + 0.5, T - SINK], [S0 - RW + 0.5, shN1 + LIPH], [mT, shN1 + LIPH], [mT, shN1 + SF], [shS1 + SF, kT - shS1 - SF], [shS1 + SF, shN0 - SF], [mT - 2, shN0 - SF], [mT - 2, T + 0.5 + fT - (mT - 2)], [fT, T + 0.5]];
  // 아래 홈: 45° 면 n−s = shN1−shK−shS0 을 SF 만큼 띄움. 발은 그릴 구멍 아래에서 끝나고 45° 로 넓어진다
  const kB = shN1 - shK - shS0 + c2, mB = shN1 + SF - kB, fB = Math.min(mB + 2, gBot);
  const holdBot = [[shS0 - SF - HW, T - SINK], [fB, T - SINK], [fB, T + 0.5], [mB + 2, T + 0.5 + (mB + 2 - fB)], [mB + 2, shN0 - SF], [shS0 - SF, shN0 - SF], [shS0 - SF, shS0 - SF + kB], [mB, shN1 + SF], [mB, shN1 + LIPH], [shS0 - SF - HW, shN1 + LIPH]];
  const holdXs = [WIN / 6, WIN / 2, WIN * 5 / 6], HWX = 10;
  fParts.push(and(prism(holdTop.map(p => F(...p)), LX0, WIN - LX0), outerP), ...holdXs.map(x => prism(holdBot.map(p => F(...p)), x - HWX / 2, x + HWX / 2)));
  if (shS1 < gs1 + gd / 2 + 1) W('가림판이 그릴 위쪽 구멍을 다 못 가림 — 모니터 레일이 그릴에 너무 가까움');
  if (SG < P.TAB_H + 0.5) W(`가림판이 앞판 탭 위로 못 지나감 — 옆으로 밀어 넣을 수 없음 (띄움 ${SG} < 탭 높이 ${P.TAB_H} + 0.5)`);
  if (shS0 - SF - HW < T + 1) W('가림판 아래 홈이 발끝 벽에 붙어 공기 길이 막힘 — 그릴을 올리거나 가림판 아래 길이를 줄일 것');
  if (shN1 + LIPH > T + MT + LT) W('가림판 위 홈이 모니터 레일보다 뒤로 튀어나옴 — 띄움을 줄일 것');
  const front = sub(add(...fParts), ...fCuts);

  // 바닥판
  const kb = SEG.bottom;
  const bParts = [panelBase([kb]), ...tabSolids('bottom'), ...lapAdd.bottom];
  const dkParts = [box(tx0, dky0, tzc, dkx1, dky1, zDk)];
  for (const [name, x0, , , , holes, , z0, yR] of BOARDS) {
    for (const [hx, hy] of holes) {
      const x = x0 + hx, y = yR - hy;
      (z0 === Z_FLOOR ? bParts : dkParts).push(sub(cyl([x, y, z0 - 0.5], [x, y, z0 + P.SO_H], P.SO_D / 2), cyl([x, y, z0 - 0.5], [x, y, z0 + P.SO_H + 0.5], P.SO_HOLE / 2)));
      if (z0 === Z_FLOOR ? !(TTk + 2 < x && x < WIN - TTk - 2) : !(tx0 + P.SO_D / 2 <= x && x <= dkx1 - P.SO_D / 2)) W(`${name} 기둥(X ${x.toFixed(1)})이 ${z0 === Z_FLOOR ? '판 끝 탭과 가까움' : '선반 밖'}`);
    }
  }
  // 단자함 벽(앞 끝은 선반 나사 자리까지) + 단자 판 홈(벽 안쪽·바닥 1mm)
  const dkScrews = [tx0 + TW / 2, tx1 - TW / 2];
  bParts.push(box(tx0, dky0, Z_FLOOR - SINK, ti0, dky1, tzc), box(ti1, dky0, Z_FLOOR - SINK, tx1, dky1, tzc));
  // 마개 다리: 함 벽을 따라 들어가는 얇은 판 2장. 끝의 둥근 돌기가 벽의 세로 홈에 딸깍 걸린다. s: 함 안쪽 방향
  const span = (a, b) => [Math.min(a, b), Math.max(a, b)], cz0 = (Z_FLOOR + tzc) / 2 + 1 - CAP.CAP_ARM_H / 2, cz1 = cz0 + CAP.CAP_ARM_H;
  const capArms = [[ti0 + TF, 1], [ti1 - TF, -1]].map(([x, s]) => ({ x, s, c: [x + s * (CAP.CAP_BUMP_R - CAP.CAP_BUMP), dky1 - CAP.CAP_ARM_L + 2] }));
  const bottom = sub(add(...bParts), ...capArms.map(a => cyl([...a.c, Z_FLOOR + 0.5], [...a.c, tzc + 1], CAP.CAP_BUMP_R + TF)), box(ti0 - TS, py0 - TF / 2, Z_FLOOR - 1, ti1 + TS, py1 + TF / 2, tzc + 1),
    ...dkScrews.map(x => cyl([x, dkS, tzc - 8], [x, dkS, tzc + 1], P.SO_HOLE / 2)), ...lapCut.bottom);
  const deck = sub(add(...dkParts), ...dkScrews.map(x => cyl([x, dkS, tzc - 1], [x, dkS, zDk + 1], TB.DECK_CLR / 2)));

  // 뒷판: 단자함 창(아래 끝까지 트임) + 선반 뒤 끝을 누르는 턱. 단자를 바꿀 땐 단자 판만 다시 뽑는다
  const kr = SEG.rear, { w0: rw0, w1: rw1 } = segFrame(kr), yr0 = REAR_IN - 0.5, yr1 = P3[0] + 0.5, wz0 = at(kr, rw0)[1];
  const uw = P.USBC_HOLE_W, uh = P.USBC_HOLE_H;
  const holesR = [['USB-C', P.USBC_X, P.USBC_Z, Math.max(uw, P.USBC_SCREW_PITCH_GUESS + P.USBC_SCREW_D) / 2, uh / 2], ['12V DC', P.DC_X, P.DC_Z, P.DC_D / 2, P.DC_D / 2]];
  const gz0 = P.REAR_GRILLE_Z0, gz1 = P.REAR_GRILLE_Z1;
  const cCuts = [box(P.USBC_X - uw / 2, py0 - 0.5, P.USBC_Z - uh / 2, P.USBC_X + uw / 2, py1 + 0.5, P.USBC_Z + uh / 2),
    ...[-1, 1].map(dx => { const x = P.USBC_X + dx * P.USBC_SCREW_PITCH_GUESS / 2; return cyl([x, py0 - 0.5, P.USBC_Z], [x, py1 + 0.5, P.USBC_Z], P.USBC_SCREW_D / 2); }),
    cyl([P.DC_X, py0 - 0.5, P.DC_Z], [P.DC_X, py1 + 0.5, P.DC_Z], P.DC_D / 2)];
  const LIP = CAP.CAP_LIP, rCuts = [box(ti0 - LIP, REAR_IN - 1, 0, ti1 + LIP, yr1, tzc + LIP)], ledge = [tx0 + 1, REAR_IN - 3, zDk + 0.2, dkx1 - 1, REAR_IN + 0.01, zDk + 2.2];
  // 팬 자리(사용자, 2026-12-29): 파이 위 뒷판에 40mm 팬을 안쪽에서 단다. 받침이 팬 테두리를 빙 둘러 막아 옆으로 새지 않고, 막힌 구멍에 인서트를 박아 바깥에 나사가 안 보인다. 팬이 없으면 그대로 환기 구멍
  const FX = P.FAN_X, FZ = P.FAN_Z, FH = FAN.FAN_W / 2, FR = FH - 1.25, YF = REAR_IN - P.FAN_PAD_H, fanBox = [FX - FH - 1, YF - FAN.FAN_T, FZ - FH - 1, FX + FH + 1, REAR_IN, FZ + FH + 1];
  const inFan = (x, z) => Math.max(Math.abs(x - FX), Math.abs(z - FZ)) < FH + 1 + gd / 2 + 0.5;   // 받침에 가려질 그릴 구멍은 뺀다
  for (let z = gz0, row = 0; z <= gz1 + 1e-6; z += rowp, row++) for (const x of grilleXs(row)) if (!inFan(x, z)) { rCuts.push(cyl([x, yr0, z], [x, yr1, z], gd / 2)); cnt.rear++; }
  const fp = FAN.FAN_GP, fn_ = Math.ceil(FH / fp) + 1;
  for (let j = -fn_; j <= fn_; j++) for (let i = -fn_; i <= fn_; i++) { const dx = (i + (j & 1) / 2) * fp, dz = j * fp * Math.sqrt(3) / 2; if (hypot(dx, dz) + gd / 2 <= FR + 1e-6) { rCuts.push(cyl([FX + dx, YF - 0.5, FZ + dz], [FX + dx, yr1, FZ + dz], gd / 2)); cnt.fan++; } }
  rCuts.push(cyl([FX, YF - 0.5, FZ], [FX, REAR_IN, FZ], FR));
  for (const i of [-1, 1]) for (const j of [-1, 1]) { const x = FX + i * FAN.FAN_PITCH / 2, z = FZ + j * FAN.FAN_PITCH / 2; rCuts.push(cyl([x, YF - 0.1, z], [x, P3[0] - 0.8, z], P.INSERT_HOLE / 2)); }
  const rear = sub(add(panelBase([kr]), box(...ledge), box(FX - FH - 1, YF, FZ - FH - 1, FX + FH + 1, REAR_IN + 0.01, FZ + FH + 1), ...tabSolids('rear'), ...lapAdd.rear), ...rCuts, ...lapCut.rear);
  const rearMod = sub(box(ti0 - TS + TF, py0, Z_FLOOR - 1 + TF, ti1 + TS - TF, py1, tzc - 0.15), ...cCuts);   // 평판 — 두꺼우면 너트가 안 물리고 벽이 있으면 너트를 못 돌린다(사용자, 2026-12-29)
  // 단자함 마개(사용자, 2026-12-29 "케이블 구멍만 있는 마개"): 구멍은 아래로 트여 케이블을 꽂은 채 끼우고 뺀다
  const cap = sub(add(box(ti0 - LIP + TF, dky1, wz0 + TF, ti1 + LIP - TF, P3[0], tzc + LIP - TF), ...capArms.flatMap(({ x, s, c }) => {
    const [a0, a1] = span(x, x + s * CAP.CAP_ARM_T), [b0, b1] = span(x - s * CAP.CAP_BUMP, x + s * CAP.CAP_ARM_T), xi = x + s * (CAP.CAP_ARM_T - 0.2), y1 = dky1 + 0.2;
    return [box(a0, dky1 - CAP.CAP_ARM_L, cz0, a1, dky1 + 0.5, cz1), and(cyl([...c, cz0], [...c, cz1], CAP.CAP_BUMP_R), box(b0, 0, 0, b1, P3[0], tzc)),
      { t: 'hull', pts: [cz0, cz1].flatMap(z => [[xi, y1, z], [xi + s * 1.7, y1, z], [xi, y1 - 1.7, z]]) }];   // 다리 뿌리는 45° 로 덧댄다 — 세워 뽑아 층 사이가 약하다
  })), ...holesR.flatMap(([, x, z]) => [box(x - P.CAP_HOLE / 2, dky1 - 1, 0, x + P.CAP_HOLE / 2, yr1, z), cyl([x, dky1 - 1, z], [x, yr1, z], P.CAP_HOLE / 2)]));
  if (dky1 - CAP.CAP_ARM_L < py1 + 5) W('단자함이 얕아 마개 다리가 단자 판에 닿음');
  const rz0 = wz0, rz1 = at(kr, rw1)[1];
  for (const [name, x, z, hx, hz] of holesR) if (!(ti0 + 2.5 <= x - hx && x + hx <= ti1 - 2.5 && wz0 + 3 <= z - hz && z + hz <= tzc - 3)) W(`${name} 구멍이 단자함 벽·창 가장자리에 너무 가까움`);
  if (tx0 < LX0 || tx1 > WIN - LX0) W('단자함이 판 끝 탭 자리에 걸림');
  if (tx1 > P.PI_X - P.PI_USB_CLR) W(`단자함이 파이 왼쪽 USB-A·이더넷 플러그 자리(${P.PI_USB_CLR}mm)에 들어감`);
  if (zDk + 2.2 > gz0 - gd / 2 - 1) W('선반을 누르는 턱이 뒤 그릴 줄과 겹침');
  for (let i = 0; i < holesR.length; i++) for (let j = i + 1; j < holesR.length; j++) {
    const [na, xa, za, ha, va] = holesR[i], [nb, xb, zb, hb, vb] = holesR[j];
    if (Math.abs(xa - xb) < ha + hb + 3 && Math.abs(za - zb) < va + vb + 3) W(`${na} 구멍과 ${nb} 구멍이 겹침`);
  }
  if (!(rz0 < gz0 - gd / 2 && gz1 + gd / 2 < rz1)) W('뒤 그릴이 뒷판 곧은 부분 밖');

  // 위판
  const kt = SEG.top, { w0: tw0, w1: tw1 } = segFrame(kt);
  if (tw1 - tw0 < 21) W(`앞판이 윗면을 너무 많이 감쌈 — 위판 곧은 부분 ${(tw1 - tw0).toFixed(1)}mm`, 'error');
  // 안테나 자리(사용자, 2026-12-29 "안테나는 내부에"): 리브 두 줄 사이를 블록으로 잇고, 판 바로 위로 케이블 타이 구멍을 뚫는다. 타이가 블록과 안테나를 함께 감는다
  const wA = f => tw0 + (tw1 - tw0) * f, [wr0, wr1] = [wA(RIBS_W.top[0]), wA(RIBS_W.top.at(-1))], wm = (wr0 + wr1) / 2, antPt = at(kt, wm, RH - 1.5 + ANT.ANT_D / 2 + 1);   // 홈 반지름은 막대보다 1 크다
  const antC = at(kt, wm, RH - 1.5 + ANT.ANT_D / 2);
  const top = sub(add(panelBase([kt], null, WRAP), ...tabSolids('top'), ...lapAdd.top,
    ...RIBS_W.top.map(f => sub(lbox(kt, RX0, RX1, at(kt, wA(f), (RH - SINK) / 2), RT, RH + SINK), ...topKeep)),
    ...ANT.TIE_XS.map(x => sub(lbox(kt, x - ANT.TIE_L / 2, x + ANT.TIE_L / 2, at(kt, wm, (RH - SINK) / 2), wr1 - wr0, RH + SINK), ...topKeep))),
    ...ANT.TIE_XS.flatMap(x => [lbox(kt, x - ANT.TIE_W / 2, x + ANT.TIE_W / 2, at(kt, wm, ANT.TIE_H / 2), wr1 - wr0 + RT + 2, ANT.TIE_H), cyl(at3(x - ANT.TIE_L, antPt), at3(x + ANT.TIE_L, antPt), ANT.ANT_D / 2 + 1)]),
    ...lapCut.top);

  // ---- 옆 프레임: face = 판 끝이 닿는 안쪽 면 X, sg = 바깥 방향 ----
  const FT = P.FRAME_T, FL = P.FRAME_LIP, FRAME_OUT = outline(FL);
  const stops = [MX0 - P.STOP_FIT, WIN - MX1 - P.STOP_FIT];   // 왼쪽·오른쪽 멈춤턱 — LCD 를 창 가운데에 세운다(모니터 테두리가 좌우 달라 두 턱 길이가 다름)
  if (MX0 < 0 || MX1 > WIN) W(`LCD 를 가운데에 두면 모니터가 안쪽 폭을 벗어남 (X ${MX0.toFixed(1)}–${MX1.toFixed(1)}, 안쪽 0–${WIN})`, 'error');
  // 프레임 마개(사용자, 2026-12-21 "양쪽 다 막아야"): 슬롯 끝 단면 전체(앞판 안쪽 면 ~ 걸림턱, 위·아래 레일 사이)를 0.2 틈만 두고 채운다 → 모니터 끝이 다 가려지고 좌우로 못 움직임
  const SC = 0.2, blk = [F(S0 + SC, T + SC), F(S1 - SC, T + SC), F(S1 - SC, T + MT - SC), F(S0 + SC, T + MT - SC)];
  // 내부 FPC 안테나(사용자, 2026-12-19): 왼쪽 프레임 안쪽 면에 세워 붙인다 — 노드 안테나처럼 세로 편파, 파이(오른쪽)에서 멀다. 양쪽 프레임에 같은 붙임 자리를 파서 두 프레임이 대칭으로 남는다
  const FA = P.FPCA_L > 0, ft = rad(P.FPCA_TILT), fe = [sin(ft), cos(ft)], fn = [-cos(ft), sin(ft)], fc = [P.FPCA_Y, P.FPCA_Z];
  const fpcPoly = m => quad(fc, fe, fn, P.FPCA_L + 2 * m, P.FPCA_W + 2 * m);
  const frame = (face, sg, stop) => {
    const X = d => face + sg * d;
    const body = sub(prism(FRAME_OUT, X(0), X(FT)),
      sub(prism(outline(GF), X(-0.1), X(G_ + 0.01)), prism(rounded(Math.max(RI - GF, 0.2)), X(-0.2), X(G_ + 0.1))),
      ...BOLTS.map(b => cyl(at3(X(-1), b), at3(X(FT + 1), b), P.SCREW_CLR / 2)),
      ...(P.CBORE_DEPTH > 0 ? BOLTS.map(b => cyl(at3(X(FT - P.CBORE_DEPTH), b), at3(X(FT + 0.1), b), P.CBORE_D / 2)) : []));
    const b2 = stop > 0.4 ? add(body, prism(blk, X(0), X(-stop))) : body;
    return FA && P.FPCA_DEPTH > 0 ? sub(b2, prism(fpcPoly(0.5), X(-0.1), X(P.FPCA_DEPTH))) : b2;
  };
  stops.forEach((s, i) => { if (s <= 0.4) W(`${i ? '오른쪽' : '왼쪽'} 모니터 멈춤턱이 ${s.toFixed(1)}mm 라 뺌 — 모니터가 그쪽 프레임에 닿음`, 'info'); });
  if (P.CBORE_DEPTH > FT - 3) W(`볼트 머리 자리가 깊어 프레임이 ${(FT - P.CBORE_DEPTH).toFixed(1)}mm 만 남음`);
  if (P.GROOVE >= FT - 2) W('프레임 홈이 프레임 두께에 비해 깊음', 'error');

  // ---- 참고 형상 ----
  const monC = F(sc, T + MT / 2);
  const refs = { REF_monitor: prism(quad(monC, U, V, P.MON_H, P.MON_T), MX0, MX1),
    REF_antenna: cyl(at3((ANT.TIE_XS[0] + ANT.TIE_XS[1] - ANT.ANT_L) / 2, antC), at3((ANT.TIE_XS[0] + ANT.TIE_XS[1] + ANT.ANT_L) / 2, antC), ANT.ANT_D / 2) };   // 왼쪽 두 자리에 — 파이에서 먼 쪽
  if (FA) refs.REF_fpc = prism(fpcPoly(0), -P.FPCA_DEPTH, -P.FPCA_DEPTH + 0.4);
  refs.REF_fan = sub(box(FX - FH, YF - FAN.FAN_T, FZ - FH, FX + FH, YF, FZ + FH), cyl([FX, YF - FAN.FAN_T - 1, FZ], [FX, YF + 1, FZ], FR));
  const tops = {};
  for (const [name, x0, w, d, hgt, , ref, z0, yR] of BOARDS) {
    const tz = z0 + P.SO_H + 1.6 + hgt;
    tops[name] = tz;
    refs[ref] = box(x0, yR - d, z0 + P.SO_H, x0 + w, yR, tz);
  }

  // ---- 검사 ----
  const sLo = S0 - RW - 1, sHi = S1 + RW + 1, nBack = T + MT + LT + P.MON_BACK_CLR;
  const corners = [...BOARDS.map(([name, x0, w, d, , , , z0, yR]) => [name, x0, w, [[yR - d, tops[name]], [yR, tops[name]], [yR - d, z0 + P.SO_H]]]), ['보드 선반', tx0, dkx1 - tx0, [[dky0, zDk], [dky0, tzc]]]];
  for (const [name, x0, w, pts] of corners) {
    for (const [y, z] of pts) {
      const [s_, n_] = SN(y, z);
      if (sLo < s_ && s_ < sHi && n_ < nBack) W(`${name} 모서리(Y ${y.toFixed(1)}, Z ${z.toFixed(1)})가 모니터 뒤 ${P.MON_BACK_CLR}mm 플러그 자리에 들어감`);
      if (!inside([y, z], INNER_R, 0.5)) W(`${name} 모서리(Y ${y.toFixed(1)}, Z ${z.toFixed(1)})가 몸통 밖`);
    }
    if (x0 < 0 || x0 + w > WIN) W(`${name} 이 안쪽 폭(0–${WIN}) 밖 — X ${x0.toFixed(1)}–${(x0 + w).toFixed(1)}`);
    else if (x0 + w > WIN - TTk - 1 || x0 < TTk + 1) W(`${name} 이 판 끝 탭 자리(양 끝 ${TTk}mm)에 걸림`);
  }
  // 보드끼리 3mm 띄우고, 파이 왼쪽(USB-A·이더넷 — HDMI 가 뒤를 보면 이쪽)은 PI_USB_CLR 비운다(사용자 "주변에 공간 여유", 2026-12-17)
  BOARDS.forEach(([na, xa, wa], i) => BOARDS.slice(i + 1).forEach(([nb, xb, wb]) => { if (xa < xb + wb + 3 && xb < xa + wa + 3) W(`${na}와 ${nb} 사이가 3mm 보다 가까움`); }));
  const usbTop = Z_FLOOR + P.SO_H + 1.6 + 16;   // 파이 USB-A 2층 잭 높이 16
  if (dkx1 > P.PI_X - P.PI_USB_CLR && tzc < usbTop + 2) W(`선반 밑면(Z ${tzc.toFixed(1)})이 파이 USB-A 잭 윗면(${usbTop.toFixed(1)}) + 2mm 보다 낮아 플러그 자리를 막음`);
  if (dkx1 > P.PI_X - 3) W('선반이 파이 위로 올라감');
  const plugY = z => FOOT[0] + (nBack - (z - FOOT[1]) * V[1]) / V[0];   // 높이 z 에서 모니터 뒤 플러그 자리가 끝나는 Y
  for (const [name, , z, , hz] of holesR) { const room = py0 - plugY(z + Math.max(hz, 5)); if (room < 25) W(`${name} 단자 뒤 공간이 ${room.toFixed(1)}mm 뿐 (단자 몸통 + 전선에 25mm)`); }
  const [antS, antN] = SN(...antC);
  if (sLo - ANT.ANT_D / 2 < antS && antS < sHi + ANT.ANT_D / 2 && antN < nBack + ANT.ANT_D / 2) W('위판 안테나 자리가 모니터 뒤 플러그 자리에 들어감');
  if (P.PI_X - P.PI_USB_CLR < 0) W(`파이 왼쪽 플러그 자리(${P.PI_USB_CLR}mm)가 안쪽 폭 밖`);
  // shortcut: 거싯은 삼각형 위 점 몇 개로만 본다 — 0.5mm 아래 겹침은 놓칠 수 있음, 촘촘한 배치면 점을 늘린다
  const keepBoxes = [...BOARDS.map(([name, x0, w, d, , , , z0, yR]) => [name, x0, yR - d, z0, x0 + w, yR, tops[name]]), ['보드 선반', tx0, dky0, tzc, dkx1, REAR_IN, zDk], ['단자함', tx0, dky0, Z_FLOOR, tx1, REAR_IN, tzc], ['팬 자리', ...fanBox]];
  for (const [name, x0, y0, z0, x1, y1, z1] of keepBoxes.slice(0, -1)) if (x0 < fanBox[3] && fanBox[0] < x1 && y0 < fanBox[4] && fanBox[1] < y1 && z0 < fanBox[5] && fanBox[2] < z1) W(`${name} 이 팬 자리와 겹침`);
  const hitBy = new Set();
  for (const name of ['front', 'bottom', 'rear', 'top']) for (const w of gussetWebs(name)) for (let i = 0; i <= 8; i++) for (let j = 0; j <= 4; j++) for (const d of [-GT / 2, GT / 2]) {
    const [x, y, z] = webPt(w, i / 8, j / 4, d);
    for (const [bn, x0, y0, z0, x1, y1, z1] of keepBoxes) if (x0 < x && x < x1 && y0 < y && y < y1 && z0 < z && z < z1) hitBy.add(`${KO[name] ?? '앞판'} 탭 거싯이 ${bn}에 걸림`);
  }
  for (const [nm, x, [y, z]] of lapPts) for (const [bn, x0, y0, z0, x1, y1, z1] of keepBoxes) if (x0 < x && x < x1 && y0 < y && y < y1 && z0 < z && z < z1) hitBy.add(`${nm} 이음 겹침판·보스가 ${bn}에 걸림`);
  for (const [nm, x, [y, z]] of lapPts) { const [s_, n_] = SN(y, z); if (sLo < s_ && s_ < sHi && n_ < nBack) hitBy.add(`${nm} 이음 겹침판·보스가 모니터 뒤 플러그 자리에 들어감`); }
  for (const [nm, x, [y, z]] of lapPts) { const [s_, n_] = SN(y, z); if (LX0 < x && x < WIN - LX0 && shS0 - 1 < s_ && s_ < shS1 + 1 && shN0 - 1 < n_ && n_ < shN1 + 1) hitBy.add(`${nm} 이음 겹침판·보스가 앞 그릴 가림판에 걸림`); }
  for (const t of hitBy) W(t);
  // 내부 안테나: 몸통 안(판 안쪽 면에서 3mm), 탭·거싯 밖, 금속에서 FPCA_CLR 이상. 안테나는 X≈0(왼쪽 프레임 면)
  let fpcClr = null;
  if (FA) {
    const fp = []; for (let i = 0; i <= 10; i++) for (const j of [-1, 0, 1]) { const u = (i / 10 - 0.5) * P.FPCA_L, v = j * P.FPCA_W / 2; fp.push([fc[0] + fe[0] * u + fn[0] * v, fc[1] + fe[1] * u + fn[1] * v]); }
    if (!fp.every(p => inside(p, INNER_R, 3))) W('내부 안테나가 몸통 밖이거나 판 안쪽 면에 3mm 보다 가까움');
    const BRr = hypot(TL / 2, TH) + 2;
    if (fp.some(p => BOLTS.some(q => hypot(p[0] - q[0], p[1] - q[1]) < BRr))) W('내부 안테나가 프레임 탭·거싯 자리에 걸림');
    const segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))); return hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
    const mq = quad(monC, U, V, P.MON_H, P.MON_T), inQ = p => inside(p, mq) || inside(p, [...mq].reverse());
    const monD = Math.min(...fp.map(p => inQ(p) ? 0 : Math.min(...mq.map((q, i) => segD(p, q, mq[(i + 1) % 4])))));
    const bxD = ([y, z], [, x0, y0, z0, x1, y1, z1]) => hypot(Math.max(x0, 0), Math.max(y0 - y, 0, y - y1), Math.max(z0 - z, 0, z - z1));   // 안테나 X = 0
    fpcClr = [['모니터', monD], ...keepBoxes.filter(bx => bx[0] !== '보드 선반').map(bx => [bx[0], Math.min(...fp.map(p => bxD(p, bx)))])];
    for (const [nm, d] of fpcClr) if (d < FPCA_CLR) W(`내부 안테나가 ${nm}에서 ${d.toFixed(1)}mm — ${FPCA_CLR}mm 보다 가까워 감도가 떨어짐`);
  }
  for (let i = 0; i < BOARDS.length; i++) for (let j = i + 1; j < BOARDS.length; j++) {
    const a = BOARDS[i], b = BOARDS[j];
    if (a[1] < b[1] + b[2] + 2 && b[1] < a[1] + a[2] + 2) W(`${a[0]} 과 ${b[0]} 이 X 로 겹침`);
  }

  const bodies = { Front: front, Shield: shield, Bottom: bottom, Top: top, Rear: rear, RearMod: rearMod, Deck: deck, Cap: cap, FrameL: frame(0, -1, stops[0]), FrameR: frame(WIN, 1, stops[1]) };
  const MAIN = { Front: SEG.front, Shield: SEG.front, Bottom: SEG.bottom, Top: SEG.top, Rear: SEG.rear, RearMod: SEG.rear, Cap: SEG.rear };
  // 출력 자세: 판은 바깥면이 아래로 오게 X 축으로, 프레임은 바깥면이 아래로 오게 Y 축으로 돌린다
  const printMap = name => {
    if (name === 'Deck') return (x, y, z) => [x, y, z];   // 선반은 밑면이 베드
    if (MAIN[name] != null) {
      const { nrm } = segFrame(MAIN[name]), a = rad(-90 - atan2(-nrm[1], -nrm[0]) * 180 / π), c = cos(a), s = sin(a);
      return (x, y, z) => [x, y * c - z * s, y * s + z * c];
    }
    const a = rad(name === 'FrameL' ? -90 : 90), c = cos(a), s = sin(a);
    return (x, y, z) => [x * c + z * s, y, -x * s + z * c];
  };
  const outDir = { FrameL: [-1, 0, 0], FrameR: [1, 0, 0], ...Object.fromEntries(Object.entries(MAIN).map(([n, k]) => { const { nrm } = segFrame(k); return [n, [0, -nrm[0], -nrm[1]].map(v => v * (n === 'Shield' ? 0.4 : n === 'Cap' ? 1.8 : 1))]; })), RearMod: [0, 0, 0], Deck: [0, 0, 0.6] };   // 분해 보기 방향 — 가림판은 앞판 뒤에 남게 덜, 단자 판·선반은 바닥판에서 위로 빠지는 순서대로
  const L = { outDir, nb0: T + MT + LT, OUTER, INNER_R, FRAME_OUT, F, U, V, T, WIN, DEPTH, HEIGHT, P3, sc, aw, ah, railLo, railHi, BOLTS, monQuad: quad(monC, U, V, P.MON_H, P.MON_T),
    panels: { Front: panelPoly([SEG.front, SEG.kick], WRAP), Bottom: panelPoly([kb]), Top: panelPoly([kt], null, WRAP), Rear: panelPoly([kr]) },
    boards: BOARDS.map(([name, x0, w, d, , , , z0, yR]) => ({ name, x0, w, y0: yR - d, y1: yR, z0: z0 + P.SO_H, z1: tops[name] })),
    holesR, Z_FLOOR, nBack, sLo, sHi, laps: lapPolys, lapBolts: lapBolts.length, tb: { wall: [dky0, Z_FLOOR, dky1, tzc], plate: [py0, Z_FLOOR, py1, tzc], deck: [dky0, tzc, dky1, zDk] }, ant: antC, antD: ANT.ANT_D,
    outer: [WIN + 2 * FT, DEPTH + FL, HEIGHT + FL], screenZ: F(sc, 0)[1], bolts: BOLTS.length, grille: cnt, grilleRows: [grilleXs(0), grilleXs(1)], tops, stops, MX0, fpc: FA ? { poly: fpcPoly(0), clr: fpcClr } : null, shield: shPoly };
  return { L, warn, bodies, refs, printMap };
}

// 출력 자세 메시의 크기 [x, y, z] (mm)
export function printSize(mesh, map) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], p = mesh.pos;
  for (let i = 0; i < p.length; i += 3) { const q = map(p[i], p[i + 1], p[i + 2]); for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], q[j]); hi[j] = Math.max(hi[j], q[j]); } }
  return hi.map((v, j) => v - lo[j]);
}
// M3 볼트 길이: 프레임(머리 자리 뺀 나머지) + 인서트 물림(탭 두께 − 0.5) 이하의 표준 길이
export const lapBoltLen = P => [6, 8, 10, 12].filter(l => l <= P.T + P.LAP_FIT + P.LAP_T + P.LAP_BOSS_H - 0.5).pop() ?? 6;   // M3 접시머리(머리 포함 길이): 판 + 틈 + 겹침판 + 보스
export const boltLen = P => [6, 8, 10, 12, 14, 16, 20].filter(l => l <= P.FRAME_T - P.CBORE_DEPTH + P.TAB_T - 0.5).pop() ?? 6;

// case-rx/params.json 모양(배열 값 포함)으로 — build_case.py 가 그대로 읽는다. 거꾸로 fromParamsJson 은 그 파일을 이 툴 값으로
const SPLIT = { FRONT_GRILLE_S: ['FRONT_GRILLE_S0', 'FRONT_GRILLE_S1'], REAR_GRILLE_Z: ['REAR_GRILLE_Z0', 'REAR_GRILLE_Z1'], USBC_HOLE: ['USBC_HOLE_W', 'USBC_HOLE_H'] };
export function paramsJson(P) {
  const out = { ...P, BED, BED_H: BED, ARC_N, BED_R, ...FAN, ...TB, ...CAP, ...ANT, SO_BASE_Z: 0, PI_HOLES, RAK_HOLES_GUESS: RAK_HOLES, BUCK_HOLES_GUESS: BUCK_HOLES, TABS_W, RIBS_W };
  for (const [k, [a, b]] of Object.entries(SPLIT)) { out[k] = [P[a], P[b]]; delete out[a]; delete out[b]; }
  return out;
}
export function fromParamsJson(j) {
  const o = { ...j };
  for (const [k, [a, b]] of Object.entries(SPLIT)) if (Array.isArray(j[k])) [o[a], o[b]] = j[k];
  return o;
}
