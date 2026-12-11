# 새 C6 LoRa PCB 케이스 (3D 프린트)

커스텀 PCB(Stamp C6LoRa, 1.54" OLED, 택트 4개, USB-C, 뒷면 LiPo 104060)용 케이스. `params.json` 숫자만 바꾸고 다시 돌리면 STL·STEP·미리보기가 새로 나온다.

```bash
pip install build123d numpy-stl      # 한 번만
python3 case-pcb/build_case.py       # out/Shell|Plate .stl .step, Assembly_with_refs.step, summary.json
node case-pcb/preview/shot.mjs       # out/preview.png (Playwright + three.js, case/vendor 재사용)
```

## 구조

| 부품 | 내용 |
|---|---|
| 통 `Shell` | 윗판 + 네 옆벽 한 덩어리. 윗판 밑면이 OLED 유리에 닿는다. OLED 창(활성영역 + 1mm, 위쪽 45° 모따기), 택트 스템 구멍 4개(Ø4.1) + 밑의 안내 슬리브 3mm, LED 빛 구멍 2개, M2 셀프탭 기둥 4개(윗판에서 PCB 윗면까지), 앞(-Y) 벽 USB-C 구멍 + 플러그 몸통 자리 1mm, 옆(-X) 벽 외부 접점 전선 구멍 Ø4, 뒤(+Y) 안쪽 벽에 LoRa FPC 안테나(69×20) 붙이는 0.3mm 자리. 윗면을 바닥에 두고 뒤집어 출력(서포트 없음) |
| 바닥판 `Plate` | 통 아랫구멍에 끼우는 2mm 판(틈 0.2) + 기둥 4개(PCB 밑면까지) + 배터리 모서리 안내턱. 밑에서 M2 볼트 머리 자리 |

조립: PCB 를 윗면이 아래로 가게 통에 넣고(스템이 구멍으로 나옴) → 바닥판 덮고 → 밑에서 M2 셀프탭 볼트 4개가 바닥판 기둥·PCB 구멍을 지나 윗판 기둥에 박힌다. PCB 가 위아래 기둥 사이에 꽉 물려 버튼을 눌러도 휘지 않는다. 볼트 길이는 `summary.json`(기본 M2×20).

높이(바닥 기준): 바닥판 2 → 배터리 칸 11(배터리 10 + 1) → PCB 13.0–14.6 → OLED 유리 윗면 25.9 → 윗면 27.4. 외곽 87 × 59 × 27.4mm.

## 추정값 (레이아웃 확정 후 바꿀 것)

PCB 레이아웃이 아직 바뀌는 중이라 아래는 전부 추정이다.

- 보드 82×54, 고정 구멍 모서리에서 3.5 (`BOARD_*`, `HOLES`)
- OLED 모듈 44×37, 활성영역 35.05×17.52 중심 (41, 37), PCB 윗면 ~ 유리 윗면 11.3mm (`OLED_*`) — 낮은 암헤더 + 모듈 핀 플라스틱 기준
- 택트 중심 y=10, x=18.5/33.5/48.5/63.5 (15 간격), 6×6 높이 14mm, 스템 Ø3.5 (`TACTS`, `TACT_H`, `STEM_D`) → 1.2mm 돌출. 돌출이 1–1.5mm 밖이면 summary 경고
- USB-C 중심 x=41, PCB 윗면 위 1.63 (TYPE-C-31-M-12 높이 3.26 가정), 커넥터 앞면이 보드 끝과 같아야 PCB 가 위에서 들어감
- 전선 구멍 -X 벽 y=42, LED (30,4)·(52,4)
- 안테나: 벽 안쪽은 PCB 끝과 가까워(약 0.5mm) 성능이 떨어질 수 있다. 첫 시제품 RSSI 확인

## 파일

`params.json`(치수), `build_case.py`(build123d, B-rep → STL/STEP), `preview/view.html`+`shot.mjs`(미리보기), `out/`(생성물)
