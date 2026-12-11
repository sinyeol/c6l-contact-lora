# 송신기 PCB (KiCad 10)

- `bom.csv` — JLCPCB 형식 BOM(면·메모 열 추가). 결정 이유는 `../docs/부품구성안.md`.
- `lib/c6l.*` — KiCad 기본 라이브러리에 없는 부품을 LCSC/EasyEDA 에서 `easyeda2kicad` 로 가져온 것: E22-900M22S(C411293), SH-6X6X8H-TP 택트(C42416258), XUNPU PH2.0 옆 진입(C3029440), FS8205A(C2830320), CESD5V0D3(C22643), HS154L01W4S01 OLED(C5139767). 3D 경로는 `${KIPRJMOD}/lib/c6l.3dshapes`.
- 기본 라이브러리에서 쓰는 것: ESP32-C6-MINI-1(RF_Module), TP4056-42-ESOP8·DW01A(Battery_Management), TLV75733PDBV(Regulator_Linear), USBLC6-2P6(Power_Protection), BAT54C·SS34(Diode), AO3401A·2N7002(Transistor_FET), USB_C_Receptacle_HRO_TYPE-C-31-M-12(Connector_USB).

다시 가져오기(109):

```bash
~/.venvs/build123d/bin/easyeda2kicad --full --lcsc_id C411293 C42416258 C3029440 C2830320 C22643 C5139767 --output pcb/lib/c6l --overwrite
sed -i 's#(model "pcb/lib/c6l.3dshapes/#(model "${KIPRJMOD}/lib/c6l.3dshapes/#' pcb/lib/c6l.pretty/*.kicad_mod
```

확인한 치수(2026-12-11): E22 패드 22개, 좌우 패드 중심 14.00 / 3D 높이 3.0. 택트 패드 4개 8.0×4.5, 3D 높이 8.0. OLED 9핀 2.54(가운데 기준 ±10.16), Ø3.0 구멍 4개 37.4×33.0 — 데이터시트와 같음. OLED 구멍은 메인 PCB 에서 쓰지 않으면 지운다(아래 줄 구멍이 배터리 자리 안).
