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

필요한 것: KiCad 10(PPA `kicad/kicad-10.0-releases`, 시스템 python 의 `pcbnew`), Java 25(`~/.local/share/jdk25`), Freerouting 2.6.0(`~/.local/share/freerouting/freerouting.jar`), 표준 3D 모델 일부(`~/.local/share/kicad-3dmodels`, `KICAD10_3DMODEL_DIR` — `make_fab.py` 가 설정), 가상환경 `~/.venvs/build123d`(trimesh, easyeda2kicad). Freerouting 결과는 실행마다 조금 달라서, 다시 돌린 뒤에는 `fab/summary.json` 의 `drc_errors` 0 을 확인한다.

## 설계 규칙과 주의

- 넷 클래스: 기본 0.25/0.2, 전원(VBUS·VSYS·VBAT·BATN·FS_D·VSW·3V3·GND) 0.5. 비아 0.6/0.3. 보드 끝 0.3(배선은 0.7 띠 금지).
- GND 면 양면, 패드는 통째 연결(열 차단 연결선이 배선에 막혀서), 4 mm 격자 스티칭 비아.
- Wi-Fi 칩 안테나 밑(왼쪽 끝 x 0–6.1, y 39.4–54.6) 두 층 구리 금지.
- JLC CPL 은 KiCad 좌표·회전 그대로다. 주문 화면 미리보기에서 1번 핀 방향을 확인한다.
- 회로도는 넷 이름표(전역 라벨) 방식이다. 연결은 ERC 와 DRC 의 회로도 일치 검사로 확인한다.

## 라이브러리 다시 가져오기

```bash
~/.venvs/build123d/bin/easyeda2kicad --full --lcsc_id C411293 C42416258 C3029440 C2830320 C22643 C5139767 --output pcb/lib/c6l --overwrite
sed -i 's#(model "pcb/lib/c6l.3dshapes/#(model "${KIPRJMOD}/lib/c6l.3dshapes/#' pcb/lib/c6l.pretty/*.kicad_mod
```

그 뒤 손볼 것(지금 파일에 반영됨): 모델을 `.step` 으로(EasyEDA 의 `.wrl` 과 `.step` 원점이 달라 렌더·GLB 가 어긋남), OLED 모델 오프셋 y −17.29, 배터리 커넥터 모델 z +2.8, 심볼 핀 종류 unspecified → passive.
