#!/usr/bin/env bash
# Placement -> USB pair routed alone and kept -> DSN (GND routed as traces too: no planes) -> Freerouting -> import + zone fill.
set -euo pipefail
cd "$(dirname "$0")/.."
/usr/bin/python3 gen/make_pcb.py >/dev/null
mkdir -p route
J=$(ls -d ~/.local/share/jdk25/*/ | head -1)
/usr/bin/python3 gen/usb_first.py export
"$J/bin/java" -jar ~/.local/share/freerouting/freerouting.jar -de route/usb.dsn -do route/usb.ses -mp 20 --gui.enabled=false > route/fr-usb.log 2>&1
/usr/bin/python3 gen/usb_first.py import
/usr/bin/python3 -c "import pcbnew; b=pcbnew.LoadBoard('c6l-tx.kicad_pcb'); assert pcbnew.ExportSpecctraDSN(b,'route/c6l-tx.dsn')"
python3 - <<'PY'
import re
s = open('route/c6l-tx.dsn').read()
s = re.sub(r'\n\s*\(plane GND \(polygon [^)]*\)\s*\)', '', s)   # let Freerouting connect every GND pad itself
s = re.sub(r'(\(net USB_D[PN]\w*\))\(type route\)', r'\1(type protect)', s)       # the pre-routed pair stays where it is
open('route/c6l-tx.dsn', 'w').write(s)
PY
"$J/bin/java" -jar ~/.local/share/freerouting/freerouting.jar -de route/c6l-tx.dsn -do route/c6l-tx.ses -mp 60 --gui.enabled=false > route/fr.log 2>&1
grep -E "Auto-routing|Job .* finished|unrouted" route/fr.log | tail -3
/usr/bin/python3 gen/import_route.py
