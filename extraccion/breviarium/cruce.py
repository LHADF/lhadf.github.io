#!/usr/bin/env python3
"""Cruce Breviarium.info ↔ Universalis (extraccion/latin/dias) por día, hora y papel.

Uso: python3 cruce.py <piezas.jsonl de Breviarium> <carpeta dias de Universalis> <salida.json>
"""
import collections
import glob
import json
import re
import sys
import unicodedata

HORAS = {2: 'oficio', 3: 'laudes', 4: 'tercia', 5: 'sexta', 6: 'nona', 7: 'visperas', 8: 'completas'}


def sin_acentos(s):
    s = unicodedata.normalize('NFD', s)
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    return s.replace('æ', 'ae').replace('œ', 'oe').replace('Æ', 'Ae').replace('Œ', 'Oe')


def norm(s, acentos=True):
    s = re.sub(r'[℣℟]\.?|\bV\.|\bR\.|[*†\-–—]|\(T\.\s*P\.[^)]*\)', ' ', s)
    s = re.sub(r'(?i)allel[uú]j?i?a', 'alleluia', s.replace('Alleluja', 'Allelúia').replace('alleluja', 'allelúia'))
    if not acentos:
        s = sin_acentos(s)
    s = re.sub(r'[^\w]+', ' ', s.lower())
    return re.sub(r'\s+', ' ', s).strip()


# ---------- Universalis: papeles de cada hora (como src/latin.js) ----------
def papeles_uni(bloques, hora=''):
    P = collections.defaultdict(list)
    vigilias = False
    menor = hora in ('tercia', 'sexta', 'nona')
    for b in bloques:
        if menor and b.get('alternativa') == 'lastblock' and (b.get('sub') or [''])[0].startswith('Ps'):
            continue
        ls = [l['t'] for l in b.get('lineas', [])]
        if ls and re.match(r'^(Based on|In the first Hour|If |The |This )', ls[0]):
            continue                      # notas de Universalis en inglés
        cur = [l['t'] for l in b.get('lineas', []) if l.get('cursiva')]
        s = b.get('sub', []) or []
        t = b.get('titulo', '') or ''
        s0 = s[0] if s else ''
        if s0 == 'Pro vigiliis':
            vigilias = True
            continue
        if vigilias:
            if t == 'Canticum' and not b.get('ref'):
                vigilias = False
            else:
                continue
        if re.match(r'^PSALMODIA|^CONTINUATIO', s0) or re.match(r'^Introductio|^INTRODUCTIO|^Ps 94', t):
            continue
        if t == 'Hymnus':
            P['himno'].append('\n'.join(ls))
            continue
        if re.match(r'^(Ps|Psalmus) \d', s0) or (t == 'Canticum' and b.get('ref')):
            P['salmos'].append(b.get('ref') if t == 'Canticum' else s0)
            if cur:
                P['antifonas'].append(cur[0])
            continue
        if t == 'Lectio brevis':
            P['lectio_brevis'].append(' '.join(ls))
            continue
        if t == 'Responsorium breve':
            P['resp_breve'].append(' '.join(ls))
            continue
        if t.startswith('Lectio '):
            P['lecturas'].append(' '.join(ls))
            P['lecturas_ref'].append(b.get('ref', ''))
            continue
        if t == 'Responsorium':
            P['responsorios'].append(' '.join(ls))
            continue
        if t == 'Canticum' and not b.get('ref'):
            if ls and ls[0].startswith('Te Deum'):
                continue
            if cur:
                P['ant_evang'].append(cur[0])
            continue
        if t == 'Preces':
            P['preces'].append(' '.join(ls))
            continue
        if t in ('Conscientiæ discussio', 'Evangelium') or s0.startswith('Antiphona finalis'):
            continue
        l0 = ls[0] if ls else ''
        if l0.startswith('Pater noster') or re.match(r'^(Benedicámus|Dóminus nos|Noctem|Dóminus vobíscum)', l0):
            continue
        if re.match(r'^[℣℟]\.', l0):
            P['versus'].append(' '.join(ls))
            continue
        lp = [l for l in b.get('lineas', []) if l.get('p')]
        if re.match(r'^Or[ée]mus\.?$', l0) or (lp and not re.match(r'^(Benedic|Dóminus|Noctem)', l0)):
            P['oracion'].append(' '.join(x for x in ls if not re.match(r'^(Or[ée]mus\.?|Amen\.?)$', x)))
    return P


# ---------- Breviarium: papeles de cada página ----------
def papeles_brev(piezas):
    P = collections.defaultdict(list)
    for p in piezas:
        sec, tipo, txt, alt = p['seccion'], p['tipo'], p['texto'], p['alternativa']
        if tipo == 'HYMNUS':
            P['himnos_todos'].append(txt.split('\n')[0])
            if not P['himno']:
                P['himno'].append(txt)
        elif tipo in ('PSALMUS', 'CANTICUM') and sec == 'PSALMODIA' and '(cont.)' not in p['etiqueta']:
            P['salmos'].append(p['etiqueta'] + (' ' + p['subtitulo'].split('\n')[0] if tipo == 'CANTICUM' else ''))
        elif tipo == 'ANTIPHONA' and sec == 'PSALMODIA' and not alt:
            if not P['antifonas'] or P['antifonas'][-1] != txt:
                if txt not in P['antifonas']:
                    P['antifonas'].append(txt)
        elif tipo == 'LECTIO BREVIS' and not alt:
            lineas = txt.split('\n')[1:]
            i = next((j for j, l in enumerate(lineas) if re.match(r'^V\.', l)), len(lineas))
            cuerpo, vs = lineas[:i], lineas[i:]
            P['lectio_brevis'].append(' '.join(cuerpo))
            if vs:
                P['versus'].append(' '.join(vs))
        elif sec == 'RESPONSORIUM BREVE' and tipo == 'ANTIPHONA' and alt.startswith('Loco responsorii'):
            P['resp_breve'].append(txt)     # octava de Pascua: «Hæc dies» en lugar del responsorio
        elif tipo == 'RESPONSORIUM BREVE' and not alt:
            P['resp_breve'].append(txt)
        elif tipo in ('LECTIO PRIOR', 'LECTIO ALTERA') and not alt:
            P['lecturas'].append(txt)
        elif tipo == 'RESPONSORIUM' and not alt:
            P['responsorios'].append(txt)
        elif tipo == 'ANTIPHONA' and sec in ('BENEDICTUS', 'MAGNIFICAT', 'CANTICUM EVANGELICUM') and not alt:
            if not P['ant_evang']:
                P['ant_evang'].append(txt)
        elif tipo == 'PRECES' and not alt:
            P['preces'].append(txt)
        elif tipo in ('ORATIO', 'ORATIO CONCLUSIVA') and not alt and not P['oracion']:
            P['oracion'].append(txt)
        elif tipo == 'VERSUS' and sec == 'PSALMODIA':
            P['versus'].append(txt)
    return P


def parecido(a, b):
    wa, wb = set(norm(a, False).split()), set(norm(b, False).split())
    return len(wa & wb) / max(1, len(wa | wb))


ROLES = ['himno', 'antifonas', 'salmos', 'lectio_brevis', 'resp_breve', 'versus', 'ant_evang', 'preces', 'oracion',
         'lecturas', 'responsorios']


def palabras(s):
    return norm(s, False).split()


def clase(x, y, r=''):
    import difflib
    if norm(x) == norm(y):
        return 'igual'
    if norm(x, False) == norm(y, False):
        return 'acentos'
    a, b = palabras(x), palabras(y)
    if not a or not b:
        return 'otro'
    sa, sb = set(a), set(b)
    cont = len(sa & sb) / min(len(sa), len(sb))
    r = difflib.SequenceMatcher(None, a, b, autojunk=False).ratio()
    if cont >= 0.999 or (r == 'preces' and (not sb - sa or not sa - sb)):
        return 'forma'          # mismo texto: uno abrevia o agrega rótulos, «Orémus», «Amen», la cita…
    if r >= 0.6 or cont >= 0.8:
        return 'variante'       # el mismo texto con palabras distintas
    return 'otro'               # otro texto (otra opción, otra celebración)


def limpiar(r, t):
    if r == 'oracion':
        t = re.sub(r'^Or[ée]mus[:.]?\s*', '', t)
        t = re.split(r'\bAmen\.', t)[0]
    if r == 'lecturas':
        ls = t.split('\n')
        while ls and (re.match(r'^[\d(]', ls[0]) or len(ls[0]) < 80 and not ls[0].endswith(('.', ',', ';', ':'))):
            ls = ls[1:]
        t = '\n'.join(ls)
    if r == 'preces':
        t = re.split(r'\n?(?:Pater noster|Præcéptis salutáribus|Et nunc|Nunc ómnia|Orémus|Ad complénda)', t)[0]
    if r == 'resp_breve':
        t = re.sub(r'Glória Patri( et Fílio \* et Spirítui Sancto)?\.', ' ', t)
    return t


def comparar(U, B):
    out = {}
    for r in ROLES:
        if r == 'salmos':
            continue
        u, b = U.get(r, []), B.get(r, [])
        if r == 'antifonas':
            u = list(dict.fromkeys(u))
        if r == 'himno':
            u = [x.split('\n')[0] for x in u]
            todos = B.get('himnos_todos', [])
            res = []
            for x in u:
                if any(norm(x, False) == norm(y, False) for y in todos):
                    y = next(y for y in todos if norm(x, False) == norm(y, False))
                    res.append(('igual' if norm(x) == norm(y) else 'acentos', x, y))
                else:
                    res.append(('otro', x, todos[0] if todos else ''))
            out[r] = res
            continue
        res = []
        for i in range(max(len(u), len(b))):
            x = u[i] if i < len(u) else None
            y = b[i] if i < len(b) else None
            if x is None:
                res.append(('falta_uni', '', y))
            elif y is None:
                res.append(('falta_brev', x, ''))
            elif x.startswith('Based on the liturgy'):
                res.append(('falta_uni', x, y))
            else:
                res.append((clase(limpiar(r, x), limpiar(r, y), r), x, y))
        out[r] = res
    return out


def main(piezas, carpeta_uni, salida):
    # Breviarium por (fecha, a, k)
    pag = collections.defaultdict(list)
    for l in open(piezas, encoding='utf-8'):
        p = json.loads(l)
        if p['a'] in HORAS:
            pag[(p['fecha'], p['a'], p['k'])].append(p)
    cel = {}
    for (f, a, k), ps in pag.items():
        cel[(f, k)] = ps[0]['celebracion']
    porDia = collections.defaultdict(set)
    for (f, a, k) in pag:
        porDia[(f, a)].add(k)
    filas = []
    for fn in sorted(glob.glob(carpeta_uni + '/*.json')):
        for d in json.load(open(fn))['dias']:
            f = d['fecha']
            for a, h in HORAS.items():
                if h not in d['horas']:
                    continue
                U = papeles_uni(d['horas'][h], h)
                mejor = None
                for k in sorted(porDia.get((f, a), [])):
                    B = papeles_brev(pag[(f, a, k)])
                    c = comparar(U, B)
                    pts = sum({'igual': 3, 'acentos': 3, 'forma': 3, 'variante': 1}.get(x[0], 0)
                              for r in c.values() for x in r)
                    if mejor is None or pts > mejor[0]:
                        mejor = (pts, k, B, c)
                if not mejor:
                    filas.append({'fecha': f, 'hora': h, 'cel_uni': d['celebracion'], 'sin_breviarium': True})
                    continue
                _, k, B, c = mejor
                filas.append({'fecha': f, 'hora': h, 'k': k, 'cel_uni': d['celebracion'], 'cel_brev': cel[(f, k)],
                              'salmos_uni': U.get('salmos', []), 'salmos_brev': B.get('salmos', []),
                              'cmp': {r: [list(x) for x in v] for r, v in c.items()}})
    json.dump(filas, open(salida, 'w', encoding='utf-8'), ensure_ascii=False)
    tot = collections.Counter()
    for fl in filas:
        for r, v in fl.get('cmp', {}).items():
            for x in v:
                tot[(r, x[0])] += 1
    for r in ROLES:
        print(f"{r:14}", {e: tot[(r, e)] for e in ('igual', 'acentos', 'forma', 'variante', 'otro', 'falta_brev', 'falta_uni') if tot[(r, e)]})
    print('horas', len(filas), 'sin breviarium', sum(1 for f in filas if f.get('sin_breviarium')))


if __name__ == '__main__':
    main(*sys.argv[1:4])
