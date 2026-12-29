# 송신기 PCB (KiCad 10)

rev A, 2026-12-11 (2026-12-12 검토 수정 반영 — `../docs/부품구성안.md` "rev A 검토 수정"). 56×66 mm 4층 1.6 mm, 검정 기판·흰 글자(JLC 주문 때 색 선택), 실크 `CROWNY SOLUTION LORA REV.A` 앞뒤(안쪽 두 층 = 접지면, `gen/import_route.py` 가 넣음. USB 두 선은 `gen/usb_first.py` 가 먼저 배선). 결정과 이유는 `../docs/부품구성안.md`, 케이스는 `../case-pcb/`.
검토 페이지(3D·렌더·회로도·BOM): https://claude.ai/artifact/HHUDF9LqgXkC776DRaFQUP

## 파일

| 경로 | 내용 |
|---|---|
| `gen/circuit.py` | **원본.** 부품·핀·넷·배치 좌표(케이스 좌표: 보드 왼쪽 아래 원점, y 위). 회로를 바꾸면 여기만 고친다 |
| `c6l-tx.kicad_sch` / `.kicad_pcb` / `.kicad_pro` | 위에서 생성(손으로 고치면 다음 생성 때 덮어씀) |
| `fab/c6l-tx-gerber.zip` | JLC 업로드용 거버 + 드릴 |
| `fab/c6l-tx-bom-jlc.csv`, `fab/c6l-tx-cpl-jlc.csv` | JLC 조립 BOM·좌표(J3 구멍, 테스트 패드 TP1–5, OLED 는 빠짐) |
| `fab/c6l-tx-schematic.pdf`, `fab/render-*.png`, `fab/summary.json`, `drc.json`, `erc.json` | 확인용 |
| `bom.csv` | 구매용 전체 BOM(손납땜 포함, 메모) |
| `lib/c6l.*` | 기본 라이브러리에 없는 부품(LCSC/EasyEDA 변환), `gen/models.json` 은 3D 모델 오프셋 |
| `review/index.html` | 검토 페이지 원본 |

## 다시 만들기 (109)

```bash
cd pcb/gen && python3 make_sch.py && cd ..   # 회로도 + ERC 대상
gen/route.sh                                 # 배치(make_pcb.py) → DSN → Freerouting → 가져오기·GND 면·스티칭 비아
cd gen && python3 make_fab.py && cd ..       # 거버·드릴·BOM·CPL·STEP·GLB·렌더·DRC/ERC
~/.venvs/build123d/bin/python gen/make_review.py   # 검토 페이지 자료(케이스 STL 과 합친 3D)
```

필요한 것: KiCad 10(PPA `kicad/kicad-10.0-releases`, 시스템 python 의 `pcbnew`), Java 25(`~/.local/share/jdk25`), Freerouting 2.6.0(`~/.local/share/freerouting/freerouting.jar`), 표준 3D 모델 일부(`~/.local/share/kicad-3dmodels`, `KICAD10_3DMODEL_DIR` — `make_fab.py` 가 설정), 가상환경 `~/.venvs/build123d`(trimesh). Freerouting 결과는 실행마다 조금 달라서, 다시 돌린 뒤에는 `fab/summary.json` 의 `drc_errors` 0 을 확인한다.

## 설계 규칙과 주의

- 넷 클래스: 기본 0.25/0.2, 전원(VBUS·VSYS·VBAT·BATN·FS_D·VSW·3V3·GND) 0.5. 비아 0.6/0.3. 보드 끝 0.3(배선은 0.7 띠 금지).
- GND 면 양면, 패드는 통째 연결(열 차단 연결선이 배선에 막혀서), 4 mm 격자 스티칭 비아.
- Wi-Fi 칩 안테나 밑(왼쪽 끝 x 0–6.1, y 39.4–54.6) **네 층 모두** 구리 금지(`import_route.py` 가 금지 구역을 안쪽 층까지 넓히고, `make_fab.py` 가 구리가 있으면 멈춘다).
- USB: J1 → USBLC6 → R27/R28 22Ω(MCU 옆, 값 조정용) → U1. 층을 바꾸는 비아마다 옆에 GND 비아(`import_route.py`).
- U4 는 방열패드형 TLV75733PDRV(WSON-6 2×2). 패드 안에는 비아를 두지 않는다. 손으로 바꿀 때는 열풍기.
- JLC CPL 은 KiCad 좌표·회전 그대로다. 주문 화면 미리보기에서 1번 핀 방향을 확인한다.
- 회로도는 넷 이름표(전역 라벨) 방식이다. 연결은 ERC 와 DRC 의 회로도 일치 검사로 확인한다.

## 라이브러리

부품 파일은 `pcb/lib/c6l*` 에 들어 있으니 다시 받지 않는다. EasyEDA 가 자동 접근을 거부하므로(2026-12-29 확인) `easyeda2kicad` 로 받지 않는다. 부품을 넣거나 바꿀 때는:

1. LCSC 제품 정보에서 패키지(`encapStandard`)와 데이터시트 주소(`pdfUrl`)를 얻는다. `result` 가 `null` 이면 LCSC 에 없는 번호이니(예: U6 C411293) 제조사 데이터시트를 찾는다.
   ```bash
   curl -s "https://wmsc.lcsc.com/ftps/wm/product/detail?productCode=C2830320" | python3 -c "import json,sys; r=json.load(sys.stdin)['result']; print(r['productModel'], r['encapStandard'], r['pdfUrl'])"
   ```
2. 표준 패키지는 KiCad 기본 풋프린트(`/usr/share/kicad/footprints`)를 쓰고 데이터시트 치수와 맞춰 본다.
3. 기본 풋프린트에 없으면 데이터시트의 권장 패드대로 `pcb/lib/c6l.pretty` 에 만든다.

지금 파일은 EasyEDA 원본에서 이렇게 고친 것이다: 모델을 `.step` 으로(EasyEDA 의 `.wrl` 과 `.step` 원점이 달라 렌더·GLB 가 어긋남), OLED 모델 오프셋 y −17.29, 배터리 커넥터 모델 z +2.8, 심볼 핀 종류 unspecified → passive.

## 발주 전·주문 화면 확인 (2026-12-12 3자 검토)

- **OLED 모듈(C5139767)과 LiPo 셀을 먼저 사서** 핀 실크 순서(GND VCC SCL SDA RES DC CS FS0 CS2), 핀 줄 위치, 조립 높이, 셀 전선 극성을 잰 뒤 기판을 발주한다.
- JLC 주문: 4층, 검정, **Standard 양면 조립**(윗면 7개·뒷면 63개), 작은 기판용 공정 레일, Confirm Parts Placement.
- 조립 미리보기에서 확인: U1(좌표가 패드 영역 중심이라 몸체 중심보다 2.7mm 오른쪽 — 모델이 패드에 맞는지), 극성 부품 1번 핀(U2 U3 U4 U5 Q1–Q6 D1 D6 D7 D2 D3 J1 J2 U6). 고친 회전값은 `gen/make_fab.py` 에 표로 남긴다.
- 재고: U4 C2868428, U1 C5736265, U6 C411293, SW C42416258.

## 받은 뒤 첫 전원 (순서대로)

1. 배터리·USB 없이 멀티미터로 단락 확인: TP1(3V3)–TP2(GND), TP3(VBAT)–GND, TP4(VSW)–GND.
2. OLED 납땜: 헤더 짧은 다리를 주 PCB 로, 모듈 위로 나온 핀을 PCB 윗면 위 5.15mm 이하로 자른다(`../case-pcb/README.md`).
3. 전류 제한 전원(4.0V, 100mA)을 J2 에 — **1번 핀이 +**(실크 `+ BAT`). 꽂는 순간 켜진다(C16). TP4 ≈ 4.0V, TP1 = 3.3V.
4. USB 를 꽂고 굽는다. 포트가 안 보이면 SW1(IO9)을 누른 채 전원을 다시 넣는다(SW3 은 누르지 않는다 — IO8 은 1 이어야 함). 리셋 버튼은 없고 EN 은 TP5.
5. 시험 펌웨어 `../fw-test-pcb/` 를 굽는다: `arduino-cli compile --fqbn esp32:esp32:esp32c6:CDCOnBoot=cdc fw-test-pcb && arduino-cli upload --fqbn esp32:esp32:esp32c6:CDCOnBoot=cdc -p <포트> fw-test-pcb`. 화면(테두리 + 4줄)과 USB 시리얼에 VSW·USB 전압, 버튼 1–4, 접점 1–2, `LoRa 0`(0 = 초기화 성공)이 나온다. SW2 = 시험 송신 1회(안테나를 꽂고), SW4 2초 뒤 떼면 꺼진다. 화면이 뒤집혀 있으면 `U8G2_R0` 을 `U8G2_R2` 로.
   빈 칩·옛 펌웨어는 KILL 을 못 하므로 끌 때는 전원을 뽑는다. 지금 `.ino` 는 이 보드용이 아니다(IO 확장칩·SSD1306·TCXO 3.0V) — `../docs/부품구성안.md` "펌웨어 변경점"을 반영한 시험 펌웨어가 먼저 필요하고, IO16 은 UART TX 로 쓰지 않는다.
6. 실제 셀은 극성을 재고 꽂는다(역접속 보호 없음). DW01A 가 차단 상태로 시작하면 USB 를 한 번 꽂아 푼다.
7. 측정: 배터리 삽입 켜짐, SW4 켜기, KILL(버튼을 뗀 뒤) 끄기와 재래치 없음, USB 탈착 때 3V3 처짐, 꺼진 상태에서 USB 를 꽂았을 때 IO0·3V3·VSW 전압, 꺼진 상태 USB 삽입으로 켜지는지(배터리 전압에 따라 다름 — 펌웨어가 기대지 않는다), 충전 + OTA 때 U4·U2 온도.
