#!/usr/bin/env python3
"""Junta Breviarium con Universalis para «Solo latín» → extraccion/breviarium/dias/AAAA-MM.json.

Uso: python3 extraccion/breviarium/juntar.py BREV_DIR SALMOS_APP.json

BREV_DIR es la salida de a_latin.py (días de Breviarium en el formato de Universalis, con su citas.json).
- Fuera del período de Universalis (extraccion/latin/dias), el día entero de Breviarium (reemplaza todas las horas).
- Dentro de ese período manda Universalis, salvo en las horas en que sus salmos no son los que arma la app y los de
  Breviarium sí (decisión de Juana, 1/12/2026: «la que coincide con la app»; p. ej. Laudes del Miércoles de Ceniza):
  esas horas van enteras de Breviarium («reemplaza»).
- Himnos: si el de Breviarium no es el de Universalis, va como otra opción («himnos»; Juana, 1/12/2026: las dos).
- Hora intermedia de Breviarium: trae solo la salmodia corriente. Se marca («firstblock», como Universalis) y se le
  suma la complementaria (salmos graduales) de Universalis, con sus antífonas del tiempo ordinario o, si la hora
  tiene una sola antífona (fiestas), con esa. Si la corriente ya son los graduales (solemnidades), queda como está.
"""
import glob
import json
import os
import re
import sys
import unicodedata

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def pal(t):
    t = unicodedata.normalize('NFD', t.lower().replace('æ', 'ae').replace('œ', 'oe'))
    return ' '.join(re.findall(r'[a-z]+', ''.join(c for c in t if unicodedata.category(c) != 'Mn')))


def claves(bl, R):
    out = []
    for b in bl:
        s = b.get('sub') or []
        if s and re.match(r'^(Ps|Psalmus) \d', s[0]):
            out.append(R.get(s[0], s[0]))
        elif b.get('titulo') == 'Canticum' and b.get('ref'):
            out.append(R.get(b['ref'], b['ref']))
    return out


GRADUALES = {'tercia': ('119', '120', '121'), 'sexta': ('122', '123', '124'), 'nona': ('125', '126', '127')}


def complementaria(h, bl, ref):
    """Salmodia corriente de Breviarium (marcada «firstblock») + la complementaria de Universalis («lastblock»)."""
    ps = [b for b in bl if (b.get('sub') or [''])[0].startswith('Ps') or (b.get('titulo') == 'Canticum' and b.get('ref'))]
    nums = tuple(re.match(r'Ps (\d+)', (b.get('sub') or [''])[0]).group(1) for b in ps if re.match(r'Ps \d', (b.get('sub') or [''])[0]))
    if not ps or nums == GRADUALES[h]:
        return bl
    ants = {l['t'] for b in ps for l in b['lineas'] if l.get('cursiva')}
    comp = [json.loads(json.dumps(b)) for b in ref[h]]
    if len(ants) == 1:                          # una sola antífona para la hora: también para la complementaria
        a = next(iter(ants))
        for j, b in enumerate(comp):
            ls = [l for l in b['lineas'] if not l.get('cursiva')]
            b['lineas'] = ([{'t': a, 'cursiva': True, 'estrofa': True}] if j == 0 else []) + ls + \
                ([{'t': a, 'cursiva': True, 'estrofa': True}] if j == len(comp) - 1 else [])
    out, i = [], max(bl.index(b) for b in ps)
    for j, b in enumerate(bl):
        out.append({**b, 'alternativa': 'firstblock'} if b in ps else b)
        if j == i:
            out += comp
    return out


def main(brev, app_json):
    sal = json.load(open(os.path.join(RAIZ, 'extraccion', 'latin', 'salmos.json'), encoding='utf-8'))
    R = {v['ref']: k for k, v in sal.items() if v.get('ref')}
    R.update(json.load(open(os.path.join(brev, 'citas.json'), encoding='utf-8')))
    app = json.load(open(app_json, encoding='utf-8'))
    U = {}
    for f in glob.glob(os.path.join(RAIZ, 'extraccion', 'latin', 'dias', '*.json')):
        for d in json.load(open(f, encoding='utf-8'))['dias']:
            U[d['fecha']] = d
    # salmodia complementaria del tiempo ordinario, tal como la trae Universalis (martes I del tiempo ordinario)
    ref = {h: [b for b in U['2027-01-12']['horas'][h] if b.get('alternativa') == 'lastblock' and (b.get('sub') or [''])[0].startswith('Ps')]
           for h in GRADUALES}
    salida = os.path.join(RAIZ, 'extraccion', 'breviarium', 'dias')
    os.makedirs(salida, exist_ok=True)
    meses, cambios, himnos = {}, [], 0
    for f in sorted(glob.glob(os.path.join(brev, '????-??.json'))):
        for d in json.load(open(f, encoding='utf-8'))['dias']:
            u = U.get(d['fecha'])
            for h in GRADUALES:
                if h in d['horas']:
                    d['horas'][h] = complementaria(h, d['horas'][h], ref)
            if not u:
                meses.setdefault(d['fecha'][:7], []).append({**d, 'reemplaza': sorted(d['horas'])})
                continue
            x = {'fecha': d['fecha'], 'celebracion': d['celebracion'], 'horas': {}, 'reemplaza': [], 'himnos': {}}
            for h, bl in d['horas'].items():
                if h not in u['horas']:
                    continue
                ka = [s['id'] for s in (((app.get(d['fecha']) or {}).get(h) or {}).get('sal') or [])]
                kb, ku = claves(bl, R), claves(u['horas'][h], R)
                if h in ('tercia', 'sexta', 'nona'):
                    ku = claves([b for b in u['horas'][h] if b.get('alternativa') != 'lastblock'], R)
                if ka and kb == ka and ku != ka:
                    x['horas'][h] = bl
                    x['reemplaza'].append(h)
                    cambios.append(f"{d['fecha']} {h}: Universalis {ku} → Breviarium {kb}")
                    continue
                hu = {pal(b['lineas'][0]['t'])[:40] for b in u['horas'][h] if b.get('titulo') == 'Hymnus' and b['lineas']}
                hb = [b for b in bl if b.get('titulo') == 'Hymnus' and b['lineas'] and pal(b['lineas'][0]['t'])[:40] not in hu]
                if hb and hu:
                    x['himnos'][h] = hb
                    himnos += 1
            if x['reemplaza'] or x['himnos']:
                meses.setdefault(d['fecha'][:7], []).append(x)
    for f in glob.glob(os.path.join(salida, '*.json')):
        os.remove(f)
    for mes, dias in meses.items():
        json.dump({'fuente': 'breviarium.info (fray Pavel, Ing. Karel Mráček)', 'dias': dias},
                  open(os.path.join(salida, f'{mes}.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    json.dump(json.load(open(os.path.join(brev, 'citas.json'), encoding='utf-8')),
              open(os.path.join(RAIZ, 'extraccion', 'breviarium', 'citas.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    print(f'{len(meses)} meses; horas de Breviarium en el período de Universalis: {len(cambios)}; horas con otro himno: {himnos}')
    for c in cambios:
        print('  ', c)


if __name__ == '__main__':
    main(*sys.argv[1:3])
