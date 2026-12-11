"""Tiny S-expression reader/writer for KiCad files (lists of str/float; strings keep their quotes)."""
import re

_TOK = re.compile(r'\s*(?:(\()|(\))|("(?:\\.|[^"\\])*")|([^\s()"]+))')


def parse(text):
    stack, cur = [], []
    pos = 0
    while True:
        m = _TOK.match(text, pos)
        if not m or m.end() == pos:
            break
        pos = m.end()
        o, c, s, a = m.groups()
        if o:
            stack.append(cur); cur = []
        elif c:
            done = cur; cur = stack.pop(); cur.append(done)
        else:
            cur.append(s if s is not None else a)
    return cur[0] if len(cur) == 1 else cur


def dump(x, ind=0):
    if not isinstance(x, list):
        return str(x)
    if all(not isinstance(i, list) for i in x) and len(x) < 12:
        return "(" + " ".join(map(str, x)) + ")"
    pad = "\t" * (ind + 1)
    return "(" + str(x[0]) + "".join(("\n" + pad + dump(i, ind + 1)) if isinstance(i, list) else (" " + str(i)) for i in x[1:]) + ")"


def find(x, key):
    return [i for i in x if isinstance(i, list) and i and i[0] == key]


def q(s):
    return '"' + str(s).replace('\\', '\\\\').replace('"', '\\"') + '"'


def uq(s):
    return s[1:-1] if isinstance(s, str) and s.startswith('"') else s
