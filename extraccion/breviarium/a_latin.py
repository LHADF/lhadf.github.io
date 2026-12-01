#!/usr/bin/env python3
"""Breviarium.info → el formato de los días de extraccion/latin/dias (el de Universalis), para «Solo latín».

Uso: python3 extraccion/breviarium/a_latin.py CARPETA_PAGINAS DESDE HASTA SALIDA_DIR extraccion/latin/salmos.json SALMOS_APP.json
(SALMOS_APP.json: node extraccion/latin/salmos_app.mjs DESDE HASTA SALMOS_APP.json)

Por día toma la celebración por defecto del sitio (la del calendario general: las memorias libres y el propio
dominicano van aparte); las horas que el sitio da como propio dominicano («Pro O.P.») se omiten. Vísperas y Completas
de la víspera de un domingo o una solemnidad ya son las I Vísperas y las Completas que les siguen. Cada hora es la
secuencia de bloques de Universalis: «titulo», «ref», «sub», «epigrafe» y «lineas» (t, sangria, estrofa, cursiva, p).
Escribe SALIDA_DIR/AAAA-MM.json y SALIDA_DIR/citas.json (cita de Breviarium → clave de base/salmos, para las que
Universalis no trae).
"""
import datetime as dt
import html as H
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import extraer  # noqa: E402

HORAS = {1: 'invitatorio', 2: 'oficio', 3: 'laudes', 4: 'tercia', 5: 'sexta', 6: 'nona', 7: 'visperas', 8: 'completas'}
OP = re.compile(r'^(Pro|Per)\s+O\.?\s*P\.?:', re.I)
CHECO = [(r'\bSrov\.+\s*', 'Cf. '), (r'\bŘím\b', 'Rom'), (r'\bŽl\b', 'Ps'), (r'\bZj\b', 'Ap'), (r'\bIz\b', 'Is'), (r'\(Č ', '(Num ')]
CHECO_TEXTO = re.compile(r'[ěščřžůťďňĚŠČŘŽŮ]')


def sin_checo(t):
    for a, b in CHECO:
        t = re.sub(a, b, t)
    return t


def renglones(frag, prosa=False):
    """HTML de una pieza → renglones con sus marcas (sangría, estrofa, número de versículo)."""
    s = re.sub(r'<!--.*?-->', '', frag, flags=re.S)
    s = re.sub(r'<font color=["\']#FF0000["\']>\s*<sup>\s*\d+[a-z]?\s*</sup>\s*</font>', '\x02', s)
    s = re.sub(r'<sup>.*?</sup>', '', s, flags=re.S)
    s = re.sub(r'<p\b[^>]*>|<div\b[^>]*>|</div>|<center>|</center>', '\n\x01', s)
    s = re.sub(r'<br\s*/?>', '\n', s)
    s = re.sub(r'<[^>]+>', '', s)
    s = H.unescape(s)
    out, nueva = [], True
    for raw in s.split('\n'):
        if '\x01' in raw:
            nueva = True
            raw = raw.replace('\x01', '')
        num = '\x02' in raw
        raw = raw.replace('\x02', '')
        sang = bool(re.match(r'^[ \t]*\xa0', raw)) or bool(re.match(r'^ {3,}', raw))
        t = re.sub(r'[ \t\xa0]+', ' ', raw).strip()
        if not t or re.fullmatch(r'[IVX]+', t):     # renglón vacío o marca de parte («I», «II»)
            continue
        l = {'t': t}
        if prosa:
            l['p'] = True
            if nueva:
                l['estrofa'] = True
        else:
            if nueva:
                l['estrofa'] = True
            elif sang:
                l['sangria'] = True
        l['_num'] = num
        out.append(l)
        nueva = False
    return out


def limpio(ls):
    return [{k: v for k, v in l.items() if not k.startswith('_')} for l in ls]


def cita_salmo(etiqueta):
    """«Psalmus 30 (31), 2-17. 20-25» → «Ps 30:2-17,20-25»; «Psalmus 7 II» → «Ps 7 II»."""
    m = re.match(r'Psalmus\s+(\d+[AB]?)(?:\s*\([^)]*\))?\s*(?:,\s*([\d\s.,a-z–-]+))?\s*([IVX]+)?', etiqueta)
    if not m:
        return etiqueta
    v = re.sub(r'\s*\.\s*', ',', (m.group(2) or '').strip()).replace('–', '-').replace(' ', '')
    return f"Ps {m.group(1)}" + (f":{v}" if v else '') + (f" {m.group(3)}" if m.group(3) else '')


def bloque(titulo='', ref=None, sub=None, epigrafe=None, lineas=()):
    b = {'titulo': titulo}
    if ref:
        b['ref'] = ref
    if sub:
        b['sub'] = sub
    if epigrafe:
        b['epigrafe'] = epigrafe
    b['lineas'] = limpio(lineas)
    return b


def ant_linea(txt):
    txt = re.sub(r'\s*\(vel:[^)]*\)', '', txt)          # «(vel: Omnis spíritus… et Psalmus 150)»: rúbrica, no antífona
    return {'t': re.sub(r'\s+', ' ', txt).strip(), 'cursiva': True, 'estrofa': True}


def versiculo(lineas):
    out = []
    for t in lineas:
        t = t.strip()
        if re.match(r'^V\.', t):
            out.append({'t': '℣. ' + t[2:].strip()})
        elif re.match(r'^R\.', t):
            out.append({'t': '℟. ' + t[2:].strip()})
        elif t in ('V.', 'R.'):
            continue
        elif out:
            out[-1]['t'] += ' ' + t
    for l in out:
        l['t'] = re.sub(r'\s+', ' ', l['t']).strip()
    if out:
        out[0]['estrofa'] = True
    return out


def lectura(p, titulo):
    s = re.sub(r'<!--.*?-->', '', p['html'], flags=re.S)
    autor = re.search(r'<b>\s*([^<]+?)\s*</b>', s)
    ref = re.search(r'<div align=right><font[^>]*>([^<]+)</font></div>', s)
    fuente = re.search(r'<div align=center><font[^>]*>(\([^<]+\))</font></div>', s)
    tit = re.search(r'<div align=center><i><font[^>]*>([^<]+)</font></i></div>', s)
    cuerpo = s[max(m.end() for m in (autor, ref, fuente, tit) if m):] if any((autor, ref, fuente, tit)) else s
    r = ' '.join(x for x in [(autor.group(1).strip() if autor else ''), (ref.group(1).strip() if ref else ''),
                              (fuente.group(1).strip() if fuente else '')] if x)
    return bloque(titulo, sin_checo(r), [tit.group(1).strip()] if tit else None, None, renglones(cuerpo, prosa=True))


def responsorio(p):
    s = re.sub(r'<!--.*?-->', '', p['html'], flags=re.S)
    s = re.split(r'<font color=["\']#FF0000["\']>Vel alia', s)[0]          # lo que sigue es otra lectura a elección
    ref = re.search(r'<div align=right>(?:<font[^>]*>)?([^<]+)', s)
    texto = re.split(r'\nVel alia', p['texto'])[0]
    ls = versiculo(texto.split('\n')[1 if ref else 0:])
    for l in ls:
        l['t'] = re.sub(r'\s*\*\s*', '* ', l['t'])
    return bloque('Responsorium', sin_checo(ref.group(1).strip()) if ref else None, None, None, ls)


def oracion(p):
    t = re.sub(r'\s+', ' ', p['texto']).strip()
    oremus = bool(re.match(r'^Or[ée]mus[:.]?', t))
    t = re.sub(r'^Or[ée]mus[:.]?\s*', '', t)
    t = re.split(r'\s*\bAmen\.', t)[0].strip()
    ls = ([{'t': 'Orémus.', 'p': True, 'estrofa': True}] if oremus else []) + [{'t': t, 'p': True, **({} if oremus else {'estrofa': True})}]
    return bloque('', None, None, None, ls)


def preces(p):
    lineas = []
    for t in p['texto'].split('\n'):
        if re.match(r'^(Pater noster|Præcéptis|Et nunc|Nunc ómnia|Orémus|Ad complénda)', t):
            break
        if re.match(r'^[—–-]\s*', t):
            lineas.append({'t': '– ' + re.sub(r'^[—–-]\s*', '', t), 'sangria': True})
        else:
            lineas.append({'t': t})
    if lineas:
        lineas[0]['estrofa'] = True
    return bloque('Preces', None, None, None, lineas)


def salmo(p, ant, ant_fin):
    """Salmo o cántico con sus antífonas (en cursiva, como Universalis)."""
    ls = renglones(p['html'])
    epi = []
    if p['tipo'] == 'CANTICUM' and any(l['_num'] for l in ls):
        while ls and not ls[0]['_num']:
            epi.append(ls.pop(0)['t'])
    while ls and not ls[0]['_num'] and re.search(r'\)\.?$', ls[0]['t']):   # «… (Lc 23, 46)»: el epígrafe
        epi.append(ls.pop(0)['t'])
    if ls:
        ls[0]['estrofa'] = True
    cuerpo = ([ant_linea(ant)] if ant else []) + ls + ([ant_linea(ant_fin)] if ant_fin else [])
    sub_tit = [x for x in (p.get('subtitulo') or '').split('\n') if x and not re.match(r'^[1-3]?\s?[A-Z][a-z]+\s+\d', x)]
    if p['tipo'] == 'CANTICUM':
        ref = next((x for x in [p.get('subtitulo', '').split('\n')[0]] + epi if re.match(r'^[1-3]?\s?[A-Z][a-z]+\s+\d', x)), '')
        epi = [e for e in epi if e != ref]
        return bloque('Canticum', sin_checo(ref), sub_tit[:1] or None, sin_checo(' '.join(epi)) or None, cuerpo), ref
    ref = cita_salmo(p['etiqueta'])
    return bloque('', None, [ref] + sub_tit[:1], sin_checo(' '.join(epi)) or None, cuerpo), ref


def hora(piezas, a):
    """Las piezas de una página → bloques de la hora."""
    B = []
    piezas = sorted(piezas, key=lambda p: p['orden'])
    psal = [p for p in piezas if p['seccion'] == 'PSALMODIA' and not p['alternativa']]
    # salmodia: antífona de entrada y de salida de cada salmo
    i = 0
    ants = {}
    pend = None
    salmos = []
    for p in psal:
        if p['tipo'] == 'ANTIPHONA':
            if salmos and salmos[-1][1] is None and pend is None:
                salmos[-1][1] = p['texto']          # antífona repetida al final
            else:
                pend = p['texto']
        elif p['tipo'] in ('PSALMUS', 'CANTICUM'):
            salmos.append([p, None, pend])
            pend = None
    hechos = {}
    for p, fin, ini in salmos:
        hechos[id(p)] = (ini, fin)
    citas = []
    vistos_himno = False
    for p in piezas:
        sec, tipo, alt = p['seccion'], p['tipo'], p['alternativa']
        if sec == 'INTRODUCTIO' or OP.match(p.get('celebracion', '')):
            continue
        if tipo == 'HYMNUS' and re.match(r'Pro (uno|una|pluribus)', alt):
            # Oficio de difuntos: la última estrofa según el caso; va la de «pro pluribus» (2 de noviembre)
            if alt.startswith('Pro pluribus'):
                h = next((b for b in reversed(B) if b['titulo'] == 'Hymnus'), None)
                if h:
                    h['lineas'] += limpio(renglones(p['html']))
            continue
        if tipo == 'HYMNUS':
            if p['texto'].startswith('Te Deum'):
                B.append(bloque('Canticum', None, None, None, renglones(p['html'])))
            else:
                B.append(bloque('Hymnus', None, None, None, renglones(p['html'])))
                vistos_himno = True
        elif sec == 'PSALMODIA' and tipo in ('PSALMUS', 'CANTICUM') and id(p) in hechos:
            ini, fin = hechos[id(p)]
            b, ref = salmo(p, ini, fin)
            B.append(b)
            citas.append(ref)
        elif tipo == 'VERSUS' and sec == 'PSALMODIA':
            B.append(bloque('', None, None, None, versiculo(p['texto'].split('\n'))))
        elif tipo == 'LECTIO BREVIS' and not alt:
            ls = p['texto'].split('\n')
            j = next((k for k, l in enumerate(ls) if re.match(r'^V\.', l)), len(ls))
            B.append(bloque('Lectio brevis', sin_checo(ls[0]), None, None,
                            [{'t': ' '.join(ls[1:j]), 'p': True, 'estrofa': True}]))
            if j < len(ls):
                B.append(bloque('', None, None, None, versiculo(ls[j:])))
        elif sec == 'RESPONSORIUM BREVE' and (tipo == 'RESPONSORIUM BREVE' and not alt or tipo == 'ANTIPHONA' and alt.startswith('Loco responsorii')):
            ls = versiculo(p['texto'].split('\n')) if tipo != 'ANTIPHONA' else [{'t': p['texto'], 'estrofa': True}]
            B.append(bloque('Responsorium breve', None, None, None, ls))
        elif sec in ('BENEDICTUS', 'MAGNIFICAT', 'CANTICUM EVANGELICUM') and tipo == 'ANTIPHONA' and not alt:
            if not any(b['titulo'] == 'Canticum' and b.get('_evang') for b in B):
                b = bloque('Canticum', None, None, None, [ant_linea(p['texto'])])
                b['_evang'] = True
                B.append(b)
        elif tipo == 'PRECES' and not alt:
            B.append(preces(p))
        elif tipo in ('ORATIO', 'ORATIO CONCLUSIVA') and (not alt or re.match(r'(In ipsa|Extra ipsam) Ecclésia', alt)):
            # Dedicación: «Extra ipsam Ecclésiam dedicatam» es la del uso diario (Letrán); la de «In ipsa Ecclésia
            # dedicata» va aparte, marcada, para el caso «en la iglesia dedicada» del modo Comunes
            if alt.startswith('In ipsa'):
                b = oracion(p)
                b['alternativa'] = 'in-ipsa-ecclesia'
                B.append(b)
            elif not any(b.get('_oracion') for b in B):
                b = oracion(p)
                b['_oracion'] = True
                B.append(b)
        elif tipo in ('LECTIO PRIOR', 'LECTIO ALTERA') and not alt:
            if B and B[-1]['titulo'] in ('Lectio prior', 'Lectio altera'):
                B.append(bloque('Responsorium'))      # el sitio no trae ese responsorio: la app deja el suyo
            B.append(lectura(p, 'Lectio prior' if tipo == 'LECTIO PRIOR' else 'Lectio altera'))
        elif tipo == 'RESPONSORIUM' and not alt and sec == 'RESPONSORIUM':
            # solo el primero después de cada lectura (los demás son de las lecturas «Vel alia»)
            if B and B[-1]['titulo'] in ('Lectio prior', 'Lectio altera'):
                B.append(responsorio(p))
    for b in B:
        b.pop('_evang', None)
        b.pop('_oracion', None)
    return B, citas


def invitatorio(piezas):
    piezas = sorted(piezas, key=lambda p: p['orden'])
    labia = next((p for p in piezas if p['tipo'] == 'VERSUS' and 'lábia' in p['texto']), None)
    ls, en = [], False
    for p in piezas:
        if p['alternativa'].startswith('Vel'):
            break
        if p['tipo'] == 'ANTIPHONA':
            ls.append(ant_linea(p['texto']))
        elif p['tipo'] == 'PSALMUS' and p['etiqueta'].startswith('Psalmus 94'):
            r = renglones(p['html'])
            while r and not r[0]['_num'] and r[0]['t'].endswith(')'):
                r.pop(0)
            ls += r
            en = True
        elif en and p['tipo'] in ('PSALMUS',) and '(cont.)' in p['etiqueta']:
            ls += renglones(p['html'])
    out = []
    if labia:
        out.append(bloque('Introductio (cum Invitatorio)', None, None, None,
                          [{'t': re.sub(r'^[VR]\.\s*', '', x).strip(), 'estrofa': i == 0, 'sangria': i > 0}
                           for i, x in enumerate([l for l in labia['texto'].split('\n') if l.strip() not in ('R.', 'V.')])]))
    if ls:
        out.append(bloque('Ps 94 (95)', None, None, None, ls))
    return out


def _pal(t):
    import unicodedata
    t = unicodedata.normalize('NFD', t.lower().replace('æ', 'ae').replace('œ', 'oe'))
    return re.findall(r'[a-z]+', ''.join(c for c in t if unicodedata.category(c) != 'Mn'))


def emparejar(meses, sal, app):
    """Cada salmo o cántico → la clave de base/salmos que usa la app: por el texto latino que la app ya tiene
    (extraccion/latin/salmos.json, de Universalis) o, si no está, por la posición en la hora que arma la app ese día
    con el mismo número de salmo. Pone la cita de Universalis en el bloque (la que la app reconoce) y devuelve
    {cita de Breviarium: clave} para las que no tienen cita en Universalis."""
    idx = {}
    for k, v in sal.items():
        txt = ' '.join(v['texto']) if isinstance(v['texto'], list) else str(v['texto'])
        w = _pal(txt)
        idx.setdefault(' '.join(w[:8]), []).append((k, set(w)))
    extra, sin = {}, []
    for dias in meses.values():
        for d in dias:
            for h, bl in d['horas'].items():
                pos = [b for b in bl if (b['titulo'] == '' and b.get('sub') and b['sub'][0].startswith('Ps')) or (b['titulo'] == 'Canticum' and b.get('ref'))]
                ids = [x['id'] for x in (((app.get(d['fecha']) or {}).get(h) or {}).get('sal') or [])]
                for j, b in enumerate(pos):
                    w = _pal(' '.join(l['t'] for l in b['lineas'] if not l.get('cursiva') and not l['t'].startswith('Glória Patri')))
                    cand = idx.get(' '.join(w[:8]), [])
                    k = max(cand, key=lambda c: len(c[1] & set(w)) / max(1, len(c[1] | set(w))))[0] if cand else None
                    cita = b['sub'][0] if b['titulo'] == '' else b['ref']
                    if k:
                        if b['titulo'] == '':
                            b['sub'][0] = sal[k]['ref']
                        else:
                            b['ref'] = sal[k]['ref']
                        continue
                    num = re.search(r'(\d+)', cita)
                    if len(ids) == len(pos) and num and re.search(rf'-{num.group(1)}(\b|-)', ids[j] or ''):
                        extra.setdefault(cita, ids[j])
                    else:
                        sin.append(f"{d['fecha']} {h}: {cita}")
    return extra, sin


def main(carpeta, desde, hasta, salida, sal_json=None, app_json=None):
    os.makedirs(salida, exist_ok=True)
    d0, d1 = dt.date.fromisoformat(desde), dt.date.fromisoformat(hasta)
    meses, citas_todas, omitidas, checo = {}, {}, [], []
    d = d0
    while d <= d1:
        f = d.isoformat()
        horas, cel = {}, ''
        inv = []
        for a, nombre in HORAS.items():
            ruta = os.path.join(carpeta, f[:4], f'{f}_a{a}_k.html')
            if not os.path.exists(ruta):
                continue
            P = extraer.procesar(ruta)
            if not P:
                continue
            if OP.match(P[0]['celebracion']):
                omitidas.append(f'{f} {nombre}')
                continue
            if a == 1:
                inv = invitatorio(P)
                continue
            bl, citas = hora(P, a)
            for c in citas:
                citas_todas.setdefault(c, f'{f} {nombre}')
            horas[nombre] = bl
            if a == 3:
                cel = ((P[0].get('dia_hora') + ' · ') if P[0].get('dia_hora') else '') + P[0]['celebracion'].split(' / ')[0]
        for h in ('oficio', 'laudes'):
            if h in horas and inv:
                horas[h] = inv + horas[h]
        for h in list(horas):
            # un texto que quedó en checo no se usa: la app pone ahí el que ya tiene
            limpia = []
            for b in horas[h]:
                malos = [l for l in b['lineas'] if CHECO_TEXTO.search(l['t'])]
                if malos:
                    checo.append(f"{f} {h}: {malos[0]['t'][:70]}")
                    if b['titulo'] in ('', 'Canticum') and b.get('sub'):
                        b['lineas'] = [l for l in b['lineas'] if l not in malos]   # salmo: sin esa antífona
                    else:
                        continue
                limpia.append(b)
            horas[h] = limpia
        if horas:
            meses.setdefault(f[:7], []).append({'fecha': f, 'celebracion': cel, 'de_die': [], 'horas': horas})
        d += dt.timedelta(1)
    if sal_json and app_json:
        extra, sin = emparejar(meses, json.load(open(sal_json, encoding='utf-8')), json.load(open(app_json, encoding='utf-8')))
        json.dump(extra, open(os.path.join(salida, 'citas.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
        print(f'salmos sin clave de la app: {len(sin)}', sin[:12])
    for mes, dias in meses.items():
        json.dump({'fuente': 'breviarium.info (fray Pavel, Ing. Karel Mráček)', 'dias': dias},
                  open(os.path.join(salida, f'{mes}.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f'{sum(len(v) for v in meses.values())} días en {len(meses)} meses; horas omitidas (propio dominicano): {omitidas}')
    print('renglones con checo:', len(checo), checo[:10])


if __name__ == '__main__':
    main(*sys.argv[1:7])
