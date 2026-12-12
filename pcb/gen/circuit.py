"""Single source of truth for the C6L LoRa transmitter board (schematic + PCB are generated from this).

Coordinates are "case" coordinates in mm: origin = PCB bottom-left seen from the top, x right, y up
(USB-C on the y=0 edge). `at` is the wanted centre of the part's courtyard; side "F" = top, "B" = bottom.
Decisions and reasons: ../../docs/부품구성안.md
"""

BOARD_W, BOARD_H, BOARD_R = 56.0, 66.0, 1.0
HOLES = [(3, 3), (53, 3), (3, 63), (53, 63)]          # M2, in line with the case standoffs/bosses

LCSC = {
    "5.1k": "C23186", "2.2k": "C4190", "1M": "C22935", "1k": "C21190", "10k": "C25804", "100k": "C25803", "100": "C22775", "22": "C23345",
    "10uF": "C19702", "1uF": "C15849", "100nF": "C14663",
}
R_FP, C_FP = "Resistor_SMD:R_0603_1608Metric", "Capacitor_SMD:C_0603_1608Metric"

PARTS = []


def part(ref, sym, fp, value, lcsc, side, at, pins, rot=0, note=""):
    PARTS.append(dict(ref=ref, sym=sym, fp=fp, value=value, lcsc=lcsc, side=side, at=at, rot=rot, pins=pins, note=note))


def R(ref, value, a, b, at, side="B", rot=0):
    part(ref, "Device:R", R_FP, value, LCSC[value], side, at, {"1": a, "2": b}, rot)


def C(ref, value, a, b, at, side="B", rot=0):
    part(ref, "Device:C", C_FP, value, LCSC[value], side, at, {"1": a, "2": b}, rot)


NC = None  # no-connect

# ---------------- USB-C, ESD, VBUS sense ----------------
part("J1", "Connector:USB_C_Receptacle_USB2.0_16P", "Connector_USB:USB_C_Receptacle_HRO_TYPE-C-31-M-12",
     "TYPE-C-31-M-12", "C165948", "F", (28, 3.6),
     {**{p: "VBUS" for p in ("A4", "A9", "B4", "B9")}, **{p: "GND" for p in ("A1", "A12", "B1", "B12", "SH")},
      "A5": "CC1", "B5": "CC2", "A6": "USB_DP", "B6": "USB_DP", "A7": "USB_DN", "B7": "USB_DN", "A8": NC, "B8": NC},
     note="front flush with the board edge")
R("R1", "5.1k", "CC1", "GND", (22.5, 10.5), rot=90)
R("R2", "5.1k", "CC2", "GND", (33.5, 10.5), rot=90)
part("U5", "Power_Protection:USBLC6-2SC6", "Package_TO_SOT_SMD:SOT-23-6", "USBLC6-2SC6", "C2687116", "B", (28, 11),
     {"1": "USB_DP", "6": "USB_DP", "3": "USB_DN", "4": "USB_DN", "2": "GND", "5": "VBUS"})
C("C1", "10uF", "VBUS", "GND", (19.5, 13))
R("R6", "100k", "VBUS", "VBUS_SENSE", (11, 20), rot=90)        # also the gate pull-down of Q2 (via R7)
R("R7", "100k", "VBUS_SENSE", "GND", (11, 23.5), rot=90)
C("C17", "100nF", "VBUS_SENSE", "GND", (8.5, 22), rot=90)     # IO0 is read with the ADC: 4.75 V / 2 is below VIH
R("R22", "10k", "VBUS", "GND", (22.5, 14), rot=90)            # discharges VBUS after unplug so Q2 turns on (D1 leakage)

# ---------------- charger TP4056 + LEDs (top) ----------------
part("U2", "Battery_Management:TP4056-42-ESOP8", "Package_SO:SOIC-8-1EP_3.9x4.9mm_P1.27mm_EP2.41x3.3mm",
     "TP4056-42-ESOP8", "C16581", "B", (13.5, 11.5),
     {"1": "GND", "2": "PROG", "3": "GND", "4": "VBUS", "5": "VBAT", "6": "STDBY_N", "7": "CHRG_N", "8": "VBUS", "9": "GND"})
R("R3", "2.2k", "PROG", "GND", (13.5, 16.5))                   # about 0.5 A charge current (closed case)
C("C2", "10uF", "VBAT", "GND", (8, 11.5), rot=90)
part("D2", "Device:LED", "LED_SMD:LED_0603_1608Metric", "LED red (charging)", "C2286", "F", (18, 3), {"1": "CHRG_N", "2": "LEDR_A"})
part("D3", "Device:LED", "LED_SMD:LED_0805_2012Metric", "LED green (charged)", "C2297", "F", (38, 3), {"1": "STDBY_N", "2": "LEDG_A"})
R("R4", "1k", "VBUS", "LEDR_A", (18, 6.5))
R("R5", "1k", "VBUS", "LEDG_A", (38, 6.5))

# ---------------- battery connector + protection (cell- side) ----------------
part("J2", "c6l:WAFER-PH2.0-2PWB", "c6l:CONN-SMD_2P-P2.00_XUNPU_WAFER-PH2.0-2PWB", "PH2.0 2P side entry", "C3029440", "B",
     (51.4, 45.8), {"1": "VBAT", "2": "BATN", "3": NC, "4": NC}, note="pin 1 = +, mark polarity on silk")
part("U3", "Battery_Management:DW01A", "Package_TO_SOT_SMD:SOT-23-6", "DW01A", "C351410", "B", (42.5, 48),
     {"1": "OD", "2": "DW_CS", "3": "OC", "4": NC, "5": "DW_VCC", "6": "BATN"})
part("Q1", "c6l:FS8205A_C2830320", "c6l:SOT-23-6_L2.9-W1.6-P0.95-LS2.8-BR", "FS8205A", "C2830320", "B", (42.5, 52.5),
     {"1": "BATN", "2": "FS_D", "5": "FS_D", "3": "GND", "4": "OC", "6": "OD"})
R("R8", "100", "VBAT", "DW_VCC", (38, 47))
C("C3", "100nF", "DW_VCC", "BATN", (38, 50))
R("R9", "1k", "DW_CS", "GND", (38, 53))

# ---------------- load sharing (USB / battery) ----------------
part("D1", "Diode:SS34", "Diode_SMD:D_SMA", "SS34", "C8678", "B", (39, 13), {"1": "VSYS", "2": "VBUS"})
part("Q2", "Transistor_FET:AO3401A", "Package_TO_SOT_SMD:SOT-23", "AO3401A", "C15127", "B", (44.5, 13),
     {"1": "VBUS", "2": "VSYS", "3": "VBAT"})                 # gate = VBUS (pulled down by R6+R7)

# ---------------- power latch (SW4 long press on, KILL off) ----------------
part("Q3", "Transistor_FET:AO3401A", "Package_TO_SOT_SMD:SOT-23", "AO3401A", "C15127", "B", (31, 19.5),
     {"1": "LATCH_G", "2": "VSYS", "3": "VSW"})
R("R10", "100k", "VSYS", "LATCH_G", (35, 19.5), rot=90)
C("C16", "100nF", "LATCH_G", "GND", (31, 15.5))               # gate lags the source: plugging the battery in always boots, firmware then stays on or KILLs
part("Q4", "Transistor_FET:2N7002", "Package_TO_SOT_SMD:SOT-23", "2N7002", "C8545", "B", (31, 24),
     {"1": "HOLD_G", "2": "GND", "3": "LATCH_G"})
R("R11", "100k", "VSW", "HOLD_G", (35, 24), rot=90)
# KILL: IO14 -> R20 -> D7 -> KILL_H (C15 + R12 hold it about 0.7 s after the MCU dies, so the latch cannot
# re-arm from the charge left on VSW); Q6 + R21 empty VSW meanwhile. Firmware: KILL only after SW4 is released.
part("Q5", "Transistor_FET:AO3400A", "Package_TO_SOT_SMD:SOT-23", "AO3400A", "C20917", "B", (31, 28.5),
     {"1": "KILL_H", "2": "GND", "3": "HOLD_G"})
R("R12", "1M", "KILL_H", "GND", (35, 28.5), rot=90)
R("R20", "100", "KILL", "KILL_A", (22, 36.5), rot=90)
part("D7", "Diode:BAT54C", "Package_TO_SOT_SMD:SOT-23", "BAT54C", "C37704", "B", (22.5, 33),
     {"1": "KILL_A", "2": "KILL_A", "3": "KILL_H"})           # shortcut: BOM part instead of BAS70, swap if hot leakage cuts the hold time
C("C15", "1uF", "KILL_H", "GND", (24.5, 36.5), rot=90)
part("Q6", "Transistor_FET:AO3400A", "Package_TO_SOT_SMD:SOT-23", "AO3400A", "C20917", "B", (31, 33),
     {"1": "KILL_H", "2": "GND", "3": "DISCH"})
R("R21", "1k", "VSW", "DISCH", (27, 33), rot=90)              # 1k not 100: stays under 0.1 W if SW4 is held during KILL
part("D6", "Diode:BAT54C", "Package_TO_SOT_SMD:SOT-23", "BAT54C", "C37704", "B", (26.5, 24),
     {"1": "LATCH_G", "2": "PWR_RD", "3": "BTN_PWR"})         # common cathode = button

# ---------------- 3.3 V LDO + battery ADC ----------------
part("U4", "Regulator_Linear:TLV75733PDRV", "Package_SON:WSON-6-1EP_2x2mm_P0.65mm_EP1x1.6mm", "TLV75733PDRV", "C2868428", "B", (22, 19.5),
     {"1": "3V3", "2": NC, "3": "GND", "4": "VSW", "5": NC, "6": "VSW", "7": "GND"})   # thermal-pad package (0.42 W on USB); no vias in the pad
C("C4", "10uF", "VSW", "GND", (26.5, 19.5), rot=90)
C("C5", "10uF", "3V3", "GND", (18, 19.5), rot=90)
R("R13", "100k", "VSW", "BAT_ADC", (16, 24), rot=90)
R("R14", "100k", "BAT_ADC", "GND", (16, 27.5), rot=90)
C("C6", "100nF", "BAT_ADC", "GND", (19, 27.5), rot=90)

# ---------------- ESP32-C6-MINI-1 (chip antenna at the -X edge) ----------------
part("U1", "RF_Module:ESP32-C6-MINI-1", "RF_Module:ESP32-C6-MINI-1", "ESP32-C6-MINI-1-N4", "C5736265", "B", (9, 47),
     {"1": "GND", "2": "GND", "11": "GND", "14": "GND", **{str(i): "GND" for i in range(36, 54)},
      "3": "3V3", "8": "EN", "12": "VBUS_SENSE", "13": "PWR_RD", "5": "BAT_ADC", "6": "LORA_NRST",
      "9": "IN1", "10": "IN2", "15": "OLED_CS", "16": "LORA_DIO1", "17": "USB_DN_M", "18": "USB_DP_M",
      "19": "KILL", "20": "OLED_RES", "22": "BTN3", "23": "BTN1", "24": "OLED_DC", "25": "LORA_BUSY",
      "26": "SCK", "27": "MOSI", "28": "MISO", "29": "LORA_NSS", "30": "BTN2", "31": "LORA_RXEN",
      "4": NC, "7": NC, "21": NC, "32": NC, "33": NC, "34": NC, "35": NC},
     note="antenna end on the -X board edge, copper keep-out under it")
R("R27", "22", "USB_DN", "USB_DN_M", (19.7, 48.3))              # series pads next to the MCU (J1 -> U5 -> R -> U1), value tunable
R("R28", "22", "USB_DP", "USB_DP_M", (19.7, 46.5))
R("R15", "10k", "3V3", "EN", (21, 44), rot=90)
C("C7", "1uF", "EN", "GND", (24, 44), rot=90)
R("R16", "10k", "3V3", "BTN3", (21, 40.5), rot=90)            # IO8 strap must be high for download mode
C("C8", "10uF", "3V3", "GND", (21, 51), rot=90)
C("C9", "100nF", "3V3", "GND", (24, 51), rot=90)
R("R23", "10k", "3V3", "LORA_NSS", (28, 42), rot=90)          # both chip selects idle high while the MCU boots
R("R24", "10k", "3V3", "OLED_CS", (31, 42), rot=90)

# ---------------- E22-900M22S LoRa (IPEX corner in the +X strip) ----------------
part("U6", "c6l:E22-900M22S", "c6l:WIRELM-SMD_E22-900M22S", "E22-900M22S", "C411293", "B", (47, 30),
     {**{p: "GND" for p in ("1", "2", "3", "4", "5", "10", "11", "12", "20", "22")},
      "6": "LORA_RXEN", "7": "LORA_TXEN", "8": "LORA_TXEN", "9": "3V3", "13": "LORA_DIO1", "14": "LORA_BUSY",
      "15": "LORA_NRST", "16": "MISO", "17": "MOSI", "18": "SCK", "19": "LORA_NSS", "21": NC},
     note="DIO2 drives TXEN; antenna via the on-module IPEX")
C("C10", "10uF", "3V3", "GND", (36.5, 34), rot=90)
C("C11", "100nF", "3V3", "GND", (36.5, 37.5), rot=90)

# ---------------- OLED module (soldered on a 1x9 header), top ----------------
part("DS1", "c6l:HS154L01W4S01", "c6l:OLED-TH_HS154L01W4S01", "HS154L01W4S01 1.54in OLED", "C5139767", "F", (28, 46.5),
     {"1": "GND", "2": "3V3", "3": "SCK", "4": "MOSI", "5": "OLED_RES", "6": "OLED_DC", "7": "OLED_CS", "8": NC, "9": "OLED_CS2"},
     note="hand solder with a 1x9 header (C492408); module mounting holes not used")
R("R17", "10k", "3V3", "OLED_CS2", (24, 59.5))                 # font chip disabled
C("C12", "100nF", "3V3", "GND", (32, 59.5))

# ---------------- keys (top), all to GND, internal pull-ups except IO8 ----------------
for i, (ref, net) in enumerate((("SW1", "BTN1"), ("SW2", "BTN2"), ("SW3", "BTN3"), ("SW4", "BTN_PWR"))):
    part(ref, "c6l:SH-6X6X8H-TP", "c6l:SW-SMD_4P-L6.0-W6.0-P4.50-LS8.8-H8.0", "SH-6X6X8H-TP", "C42416258", "F",
         (11.65 + 10.9 * i, 24), {"1": net, "3": net, "2": "GND", "4": "GND"})

# ---------------- external dry contacts (solder holes, left strip) ----------------
part("J3", "Connector_Generic:Conn_01x03", "Connector_PinHeader_2.54mm:PinHeader_1x03_P2.54mm_Vertical", "contacts", "", "F",
     (3.2, 32.04), {"1": "C1_EXT", "2": "C2_EXT", "3": "GND"}, note="solder holes, no part")
part("D4", "c6l:CESD5V0D3ZA", "c6l:SOD-323_L1.8-W1.3-LS2.5-RD", "CESD5V0D3", "C22643", "B", (7, 28.5), {"1": "C1_EXT", "2": "GND"}, rot=90)
part("D5", "c6l:CESD5V0D3ZA", "c6l:SOD-323_L1.8-W1.3-LS2.5-RD", "CESD5V0D3", "C22643", "B", (7, 36), {"1": "C2_EXT", "2": "GND"}, rot=90)
R("R18", "1k", "C1_EXT", "IN1", (10, 30.5), rot=90)
R("R19", "1k", "C2_EXT", "IN2", (10, 34), rot=90)
C("C13", "100nF", "IN1", "GND", (13, 30.5), rot=90)
C("C14", "100nF", "IN2", "GND", (13, 34), rot=90)
R("R25", "10k", "3V3", "IN1", (16, 31), rot=90)               # dry contacts to GND only
R("R26", "10k", "3V3", "IN2", (16, 34.2), rot=90)

# ---------------- test pads (top, between USB-C and the keys) ----------------
for i, (net, x) in enumerate((("3V3", 6), ("GND", 11), ("VBAT", 16), ("VSW", 40), ("EN", 45))):
    part(f"TP{i + 1}", "Connector:TestPoint", "TestPoint:TestPoint_Pad_D1.5mm", net, "", "F", (x, 14), {"1": net})

POWER_NETS = {"VBUS", "VSYS", "VBAT", "BATN", "FS_D", "VSW", "3V3", "GND"}
PWR_FLAGS = ["GND", "VBUS", "BATN", "VSYS", "VSW", "FS_D", "DW_VCC"]  # VBAT and 3V3 are driven by U2 BAT and U4 OUT


def nets():
    out = {}
    for p in PARTS:
        for pin, n in p["pins"].items():
            if n:
                out.setdefault(n, []).append((p["ref"], pin))
    return out


if __name__ == "__main__":
    n = nets()
    print(len(PARTS), "parts,", len(n), "nets")
    for k in sorted(n):
        if len(n[k]) < 2:
            print("single-pin net:", k, n[k])
