"""Generate pcb/c6l-tx.kicad_sch from circuit.py: every symbol gets a net label on each pin end
(no wires), NC pins get no-connect flags, PWR_FLAGs mark the supply nets."""
import os, uuid, math
from sexpr import parse, dump, find, q, uq
import circuit as CI

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "c6l-tx.kicad_sch")
SYS = "/usr/share/kicad/symbols"
LOCAL = {"c6l": os.path.join(HERE, "..", "lib", "c6l.kicad_sym")}
G = 1.27
_libs = {}


def lib_symbols(lib):
    if lib not in _libs:
        path = LOCAL.get(lib, f"{SYS}/{lib}.kicad_sym")
        _libs[lib] = {uq(s[1]): s for s in find(parse(open(path).read()), "symbol")}
    return _libs[lib]


def flat_symbol(lib_id):
    """library symbol with `extends` resolved, renamed to lib_id (as embedded in a schematic)"""
    lib, name = lib_id.split(":")
    syms = lib_symbols(lib)
    s = syms[name]
    ext = find(s, "extends")
    if ext:
        base = syms[uq(ext[0][1])]
        bname = uq(base[1])
        props = {uq(p[1]): p for p in find(s, "property")}
        body = []
        for it in base[2:]:
            if isinstance(it, list) and it[0] == "property" and uq(it[1]) in props:
                body.append(props.pop(uq(it[1])))
            elif isinstance(it, list) and it[0] == "symbol":
                body.append(["symbol", q(uq(it[1]).replace(bname, name, 1))] + it[2:])
            else:
                body.append(it)
        body += list(props.values())
        s = ["symbol", q(name)] + body
    out = ["symbol", q(lib_id)] + [i for i in s[2:] if not (isinstance(i, list) and i[0] == "extends")]
    return out


def pins_of(sym):
    res = []
    for sub in find(sym, "symbol"):
        for p in find(sub, "pin"):
            at = find(p, "at")[0]
            res.append((uq(find(p, "number")[0][1]), float(at[1]), float(at[2]), int(float(at[3]) if len(at) > 3 else 0)))
    return res


def bbox(sym):
    pts = [(x, y) for _, x, y, _ in pins_of(sym)]
    for sub in find(sym, "symbol"):
        for g in sub:
            if isinstance(g, list) and g[0] in ("rectangle", "polyline", "circle", "arc"):
                for k in g:
                    if isinstance(k, list) and k[0] in ("start", "end", "center", "mid"):
                        pts.append((float(k[1]), float(k[2])))
                    if isinstance(k, list) and k[0] == "pts":
                        pts += [(float(xy[1]), float(xy[2])) for xy in k[1:]]
    xs, ys = zip(*pts)
    return min(xs), min(ys), max(xs), max(ys)


def snap(v):
    return round(v / G) * G


_n = [0]
def U():   # deterministic: same circuit -> same uuids -> small git diffs, stable PCB links
    _n[0] += 1
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"c6l-tx/{_n[0]}"))


ROOT = U()
items, used = [], {}
LABEL_ANGLE = {0: 180, 90: 270, 180: 0, 270: 90}   # pin body direction (lib) -> label direction (sheet)


def place(lib_id, ref, value, fp, lcsc, at, pins_nets, hidden_ref=False):
    sym = used.setdefault(lib_id, flat_symbol(lib_id))
    X, Y = snap(at[0]), snap(at[1])
    s = ["symbol", ["lib_id", q(lib_id)], ["at", X, Y, 0], ["unit", 1], ["exclude_from_sim", "no"],
         ["in_bom", "yes" if lcsc else "no"], ["on_board", "yes" if not hidden_ref else "no"], ["dnp", "no"], ["uuid", q(U())]]
    x0, y0, x1, y1 = bbox(sym)
    eff = ["effects", ["font", ["size", 1.27, 1.27]]]
    vertical = all(pa % 180 == 90 for _, _, _, pa in pins_of(sym))   # 2-pin parts standing up: text to the right
    if vertical:
        effl = eff + [["justify", "left"]]
        s.append(["property", q("Reference"), q(ref), ["at", round(X + 2.54, 2), round(Y - 1.0, 2), 0], effl + ([["hide", "yes"]] if hidden_ref else [])])
        s.append(["property", q("Value"), q(value), ["at", round(X + 2.54, 2), round(Y + 1.2, 2), 0], effl])
    else:
        s.append(["property", q("Reference"), q(ref), ["at", X, round(Y - y1 - 2.0, 2), 0], eff + ([["hide", "yes"]] if hidden_ref else [])])
        s.append(["property", q("Value"), q(value), ["at", X, round(Y - y0 + 2.0, 2), 0], eff])
    s.append(["property", q("Footprint"), q(fp), ["at", X, Y, 0], eff + [["hide", "yes"]]])
    s.append(["property", q("Datasheet"), q(""), ["at", X, Y, 0], eff + [["hide", "yes"]]])
    if lcsc:
        s.append(["property", q("LCSC"), q(lcsc), ["at", X, Y, 0], eff + [["hide", "yes"]]])
    for num, *_ in pins_of(sym):
        s.append(["pin", q(num), ["uuid", q(U())]])
    s.append(["instances", ["project", q("c6l-tx"), ["path", q("/" + ROOT), ["reference", q(ref)], ["unit", 1]]]])
    items.append(s)
    for num, px, py, pang in pins_of(sym):
        if num not in pins_nets:
            continue
        net = pins_nets[num]
        x, y = round(X + px, 2), round(Y - py, 2)
        if net is None:
            items.append(["no_connect", ["at", x, y], ["uuid", q(U())]])
        else:
            la = LABEL_ANGLE[pang % 360]
            just = ["justify", "right" if la in (180, 270) else "left", "bottom"]
            items.append(["global_label", q(net), ["shape", "passive"], ["at", x, y, la], ["fields_autoplaced", "yes"],
                          ["effects", ["font", ["size", 1.0, 1.0]], just], ["uuid", q(U())],
                          ["property", q("Intersheetrefs"), q("${INTERSHEET_REFS}"), ["at", x, y, 0],
                           ["effects", ["font", ["size", 1.0, 1.0]], ["hide", "yes"]]]])
    return x1 - x0, y1 - y0


# ---- layout: groups in rows on an A2 sheet ----
GROUPS = [
    ("USB / charger / protection", ["J1", "R1", "R2", "U5", "R27", "R28", "C1", "R6", "R7", "C17", "R22", "U2", "R3", "C2", "D2", "D3", "R4", "R5",
                                    "J2", "U3", "Q1", "R8", "C3", "R9"]),
    ("Load sharing / latch / 3V3", ["D1", "Q2", "Q3", "R10", "C16", "Q4", "R11", "Q5", "R12", "R20", "D7", "C15", "Q6", "R21", "D6", "U4", "C4", "C5", "R13", "R14", "C6"]),
    ("MCU / LoRa / OLED", ["U1", "R15", "C7", "R16", "C8", "C9", "R23", "R24", "U6", "C10", "C11", "DS1", "R17", "C12"]),
    ("Keys / contacts", ["SW1", "SW2", "SW3", "SW4", "J3", "D4", "D5", "R18", "R19", "C13", "C14", "R25", "R26", "TP1", "TP2", "TP3", "TP4", "TP5"]),
]
by_ref = {p["ref"]: p for p in CI.PARTS}
assert sum(len(g[1]) for g in GROUPS) == len(CI.PARTS), "every part must be in a group"
texts = []
y = 30.0
for title, refs in GROUPS:
    texts.append(["text", q(title), ["exclude_from_sim", "no"], ["at", 20, y - 10, 0],
                  ["effects", ["font", ["size", 2.5, 2.5], ["bold", "yes"]], ["justify", "left", "bottom"]], ["uuid", q(U())]])
    x, row_h = 30.0, 0.0
    for ref in refs:
        p = by_ref[ref]
        sym = used.setdefault(p["sym"], flat_symbol(p["sym"]))
        x0, y0, x1, y1 = bbox(sym)
        w, h = x1 - x0 + 32, y1 - y0 + 14             # room for labels left/right and ref/value text
        if x + w > 570:
            x, y = 30.0, y + row_h
            row_h = 0
        place(p["sym"], ref, p["value"], p["fp"], p["lcsc"], (x - x0 + 16, y + y1 + 6), p["pins"])
        x += w
        row_h = max(row_h, h)
    y += row_h + 18

# PWR_FLAGs on the supply nets
x = 30.0
for i, net in enumerate(CI.PWR_FLAGS):
    place("power:PWR_FLAG", f"#FLG{i + 1:02d}", "PWR_FLAG", "", "", (x, y), {"1": net}, hidden_ref=True)
    x += 25

sch = ["kicad_sch", ["version", 20231120], ["generator", q("c6l-gen")], ["generator_version", q("1.0")],
       ["uuid", q(ROOT)], ["paper", q("A2")],
       ["title_block", ["title", q("C6L LoRa transmitter")], ["date", q("2026-12-11")], ["rev", q("A")],
        ["comment", 1, q("generated from pcb/gen/circuit.py - edit that file, not this one")]],
       ["lib_symbols"] + list(used.values())] + texts + items + [["sheet_instances", ["path", q("/"), ["page", q("1")]]]]
open(OUT, "w").write(dump(sch) + "\n")
print("wrote", OUT, len(items), "items")
