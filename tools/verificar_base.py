"""Comprueba que la base (base/) esté completa y sea coherente. Corre en cada publicación.

Uso: python3 tools/verificar_base.py
"""
import glob, os, re, sys

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
sys.path.insert(0, os.path.join(RAIZ, 'tools', 'importar'))
from yaml_base import leer

B = os.path.join(RAIZ, 'base')
errores = []


def falta(cond, msg):
    if not cond: errores.append(msg)


def vr(lista, donde):
    falta(isinstance(lista, list) and lista, f'{donde}: falta')
    for e in lista or []:
        falta(isinstance(e, dict) and len(e) == 1 and set(e) <= {'V', 'R', 'texto'}, f'{donde}: cada renglón debe ser «V: …», «R: …» o «texto: …» ({e!r})')


salmos = {os.path.basename(f)[:-5]: leer(f) for f in glob.glob(os.path.join(B, 'salmos', '*.yaml'))}
for k, s in salmos.items():
    for c in ('titulo', 'texto'):
        falta(s.get(c), f'salmos/{k}.yaml: falta «{c}»')
    for e in s.get('texto') or []:
        falta(not e.startswith('Gloria al Padre'), f'salmos/{k}.yaml: el Gloria no va en el texto del salmo')

O = leer(os.path.join(B, 'ordinario', 'completas.yaml'))
vr(O.get('invocacion'), 'ordinario/completas.yaml · invocacion')
vr(O.get('bendicion'), 'ordinario/completas.yaml · bendicion')
for t in ('ordinario', 'pascua'):
    vr(O.get('responsorio', {}).get(t), f'ordinario/completas.yaml · responsorio.{t}')
    falta(O.get('cantico_evangelico', {}).get('antifona', {}).get(t), f'ordinario/completas.yaml · antífona del cántico ({t})')
for c in ('gloria', 'examen', 'oracion_solemnidad'):
    falta(O.get(c), f'ordinario/completas.yaml: falta «{c}»')

S = leer(os.path.join(B, 'salterio', 'completas.yaml'))
for j in ('domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'):
    J = S.get(j) or {}
    falta(J, f'salterio/completas.yaml: falta el {j}')
    for k in ('salmodia', 'salmodia_pascua'):
        for g in J.get(k) or []:
            falta(g.get('ant'), f'salterio/completas.yaml · {j}.{k}: antífona vacía')
            for sid in g.get('salmos') or []:
                falta(sid in salmos, f'salterio/completas.yaml · {j}.{k}: no existe base/salmos/{sid}.yaml')
    falta((J.get('lectura') or {}).get('texto'), f'salterio/completas.yaml · {j}: falta la lectura breve')
    falta(J.get('oracion'), f'salterio/completas.yaml · {j}: falta la oración')

T = leer(os.path.join(B, 'tiempo', 'completas-triduo-octava.yaml'))
for dia, x in T.items():
    falta(x.get('juego') in S, f'tiempo/completas-triduo-octava.yaml · {dia}: juego «{x.get("juego")}» no existe')

H = leer(os.path.join(B, 'himnos', 'completas.yaml'))
for t in ('ordinario', 'adviento_navidad', 'cuaresma', 'pascua'):
    falta(H.get(t), f'himnos/completas.yaml: no hay himnos para «{t}»')
M = leer(os.path.join(B, 'ordinario', 'antifonas-marianas.yaml'))
falta(M.get('año') and M.get('pascua'), 'ordinario/antifonas-marianas.yaml: faltan antífonas')

G = leer(os.path.join(B, 'gregoriano', 'completas.yaml'))
def trad(x, donde):
    if isinstance(x, dict):
        for k, v in x.items(): trad(v, f'{donde}.{k}')
    elif isinstance(x, list) and donde.split('.')[-1] == 'traduccion' or isinstance(x, list) and donde.split('.')[-1].startswith('traduccion_') and donde.split('.')[-1] != 'traduccion_versos':
        for e in x: falta(isinstance(e, str) and ' = ' in e, f'gregoriano/completas.yaml · {donde}: «{e}» debe ser «latín = español» (entre comillas si tiene «: »)')
    elif isinstance(x, str) and x.endswith('.gabc'):
        falta(os.path.exists(os.path.join(B, 'gregoriano', x)), f'gregoriano/completas.yaml · {donde}: no existe base/gregoriano/{x}')
trad(G, 'completas')

# ---------- Laudes ----------
import json, re
from datetime import date, timedelta
CAMPOS_L = ['inv_ant', 'himno', 'salmodia', 'lectura', 'responsorio', 'ant_benedictus', 'preces', 'padrenuestro_intro', 'oracion']
SL = leer(os.path.join(B, 'salterio', 'laudes.yaml'))
TL = leer(os.path.join(B, 'tiempo', 'laudes.yaml'))
SaL = leer(os.path.join(B, 'santoral', 'laudes.yaml'))
HL = leer(os.path.join(B, 'himnos', 'laudes.yaml'))
OL = leer(os.path.join(B, 'ordinario', 'laudes.yaml'))
falta((OL.get('invitatorio') or {}).get('salmo', {}).get('texto'), 'ordinario/laudes.yaml: falta el Salmo 94 del invitatorio')
falta((OL.get('cantico_evangelico') or {}).get('texto'), 'ordinario/laudes.yaml: falta el Benedictus')
def parte_l(e, donde):
    for g in e.get('salmodia') or []:
        falta(g.get('ant'), f'{donde}: antífona vacía')
        falta(g.get('salmo') in salmos, f'{donde}: no existe base/salmos/{g.get("salmo")}.yaml')
    if e.get('himno'): falta(e['himno'] in HL, f'{donde}: el himno «{e["himno"]}» no está en himnos/laudes.yaml')
    if e.get('salmodia') is not None: falta(len(e['salmodia']) == 3, f'{donde}: la salmodia debe tener tres salmos')
    if e.get('preces'): falta(e['preces'].get('preces') or e['preces'].get('renglones'), f'{donde}: preces vacías')
for sem, dias in SL.items():
    for dia, e in dias.items():
        for c in CAMPOS_L:
            if dia == 'domingo' and c in ('ant_benedictus', 'oracion'): continue   # propios de cada domingo (tiempo/laudes.yaml)
            falta(e.get(c), f'salterio/laudes.yaml · {sem}.{dia}: falta «{c}»')
        parte_l(e, f'salterio/laudes.yaml · {sem}.{dia}')
for n, e in TL.items(): parte_l(e, f'tiempo/laudes.yaml · {n}')
for n, e in SaL.items(): parte_l(e, f'santoral/laudes.yaml · {n}')
GLa = leer(os.path.join(B, 'gregoriano', 'laudes.yaml'))
for k in ('invitatorio', 'conclusion'):
    falta(os.path.exists(os.path.join(B, 'gregoriano', GLa[k]['partitura'])), f'gregoriano/laudes.yaml · {k}: no existe la partitura')
falta(len(GLa['benedictus']['versos']) == len(GLa['benedictus']['traduccion_versos']), 'gregoriano/laudes.yaml · benedictus: cada versículo necesita su traducción')
# ---------- Vísperas ----------
SV = leer(os.path.join(B, 'salterio', 'visperas.yaml')); TV = leer(os.path.join(B, 'tiempo', 'visperas.yaml'))
SaV = leer(os.path.join(B, 'santoral', 'visperas.yaml')); HV = leer(os.path.join(B, 'himnos', 'visperas.yaml'))
def parte_v(e, donde):
    for g in e.get('salmodia') or []:
        falta(g.get('ant'), f'{donde}: antífona vacía'); falta(g.get('salmo') in salmos, f'{donde}: no existe base/salmos/{g.get("salmo")}.yaml')
    if e.get('himno'): falta(e['himno'] in HV, f'{donde}: el himno «{e["himno"]}» no está en himnos/visperas.yaml')
    if e.get('salmodia') is not None: falta(len(e['salmodia']) == 3, f'{donde}: la salmodia debe tener tres piezas')
for sem, dias in SV.items():
    falta(set(dias) == {'domingo_1', 'domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes'}, f'salterio/visperas.yaml · {sem}: faltan días')
    for dia, e in dias.items():
        for c in ('himno', 'salmodia', 'lectura', 'responsorio', 'preces'): falta(e.get(c), f'salterio/visperas.yaml · {sem}.{dia}: falta «{c}»')
        parte_v(e, f'salterio/visperas.yaml · {sem}.{dia}')
for n, e in TV.items(): parte_v(e, f'tiempo/visperas.yaml · {n}')
for n, e in SaV.items(): parte_v(e, f'santoral/visperas.yaml · {n}')
MGv = leer(os.path.join(B, 'gregoriano', 'magnificat.yaml'))
falta(len(MGv['versos']) == len(MGv['traduccion_versos']), 'gregoriano/magnificat.yaml: cada versículo necesita su traducción')
# ---------- Celebraciones propias de ADF y comunes ----------
ADF = leer(os.path.join(B, 'santoral', 'adf.yaml')) or {}
CL, CV = leer(os.path.join(B, 'comunes', 'laudes.yaml')), leer(os.path.join(B, 'comunes', 'visperas.yaml'))
for n, a in ADF.items():
    falta(a.get('comun') or a.get('como') or a.get('es') or a.get('de') or a.get('propio_libro') or a.get('pendiente'),
          f'santoral/adf.yaml · {n}: falta comun, como, es, de, propio_libro o pendiente')
    if a.get('propio_libro'): falta(n in (leer(os.path.join(B, 'santoral', 'libro.yaml')) or {}), f'santoral/adf.yaml · {n}: propio_libro, pero no está en libro.yaml')
    if a.get('es'): falta(a['es'] in SaL and (a['es'] in SaV or a.get('de') or a.get('comun')), f'santoral/adf.yaml · {n}: no existe la celebración «{a["es"]}»')   # con «de», lo que falte sale de otra; con «comun», del común
    if a.get('comun'): falta(a['comun'] in CL, f'santoral/adf.yaml · {n}: no existe el común «{a["comun"]}»')
    if a.get('como'): falta(a['como'] in SaL and a['como'] in SaV, f'santoral/adf.yaml · {n}: no existe la celebración «{a["como"]}»')
for nom, C, H in (('laudes', CL, HL), ('visperas', CV, HV)):
    for k, e in C.items():
        if e.get('himno'): falta(e['himno'] in H, f'comunes/{nom}.yaml · {k}: el himno no está en himnos/{nom}.yaml')
SAL0 = {os.path.basename(f)[:-5] for f in glob.glob(os.path.join(B, 'salmos', '*.yaml'))}
# ---------- Calendarios locales, oraciones del oficio e invitatorio gregoriano ----------
LOC = leer(os.path.join(B, 'calendario', 'locales.yaml'))
for c in LOC['cambios']:
    falta(c['calendario'] == '*' or c['calendario'] in LOC['calendarios'] and (c['calendario'] in LOC['padres'] or c['calendario'] in ('ARG', 'PGY', 'BRS')), f"calendario/locales.yaml · {c.get('celebracion')}: la sigla necesita nombre (calendarios) y, si es local, país (padres)")
NC = leer(os.path.join(B, 'calendario', 'notas.yaml')) or {}
for k, v in NC.items():
    falta(re.match(r'^(\d\d-\d\d|movible) \S', k), f'calendario/notas.yaml · «{k}»: la clave es «MM-DD Nombre» o «movible Nombre»')
    for n in v: falta(n.get('calendario') in LOC['calendarios'] and n.get('texto'), f'calendario/notas.yaml · {k}: cada nota lleva calendario (sigla conocida) y texto')
    falta(c.get('grado') in ('Solemnidad', 'Fiesta', 'Memoria obligatoria') and re.fullmatch(r'\d\d-\d\d', str(c.get('fecha'))), f"calendario/locales.yaml · {c.get('celebracion')}: fecha MM-DD y grado")
OO = leer(os.path.join(B, 'ordinario', 'oraciones-oficio.yaml'))
for k in ('preparatoria', 'conclusiva'):
    for c, v in OO[k].items():
        if isinstance(v, list):
            for e in v: falta(' = ' in e, f'ordinario/oraciones-oficio.yaml · {k}.{c}: «{e}» debe ser «latín = español»')
IP = GLa['invitatorio_per_annum']
for f in (IP['antifona'], IP['salmo']): falta(os.path.exists(os.path.join(B, 'gregoriano', f)), f'gregoriano/laudes.yaml · invitatorio_per_annum: no existe {f}')
for e in [IP] + IP['estrofas']:
    for x in e['traduccion']: falta(' = ' in x, f'gregoriano/laudes.yaml · invitatorio_per_annum: «{x}» debe ser «latín = español»')
# ---------- Comunes y propio del libro ----------
for h in ('laudes', 'visperas', 'oficio', 'intermedia'):
    for k, c in (leer(os.path.join(B, 'comunes', f'{h}.yaml')) or {}).items():
        for parte in (c, c.get('primeras') or {}, *[c.get(x) or {} for x in ('tercia', 'sexta', 'nona')]):
            for g in parte.get('salmodia') or []: falta(g['salmo'] in SAL0, f'comunes/{h}.yaml · {k}: el salmo «{g["salmo"]}» no está en base/salmos')
LIB = leer(os.path.join(B, 'santoral', 'libro.yaml')) or {}
for n, d in LIB.items():
    falta(n in ADF, f'santoral/libro.yaml · {n}: no está en santoral/adf.yaml')
    for h, parte in d.items():
        if isinstance(parte, dict):
            for g in parte.get('salmodia') or []: falta(g['salmo'] in SAL0, f'santoral/libro.yaml · {n} · {h}: el salmo «{g["salmo"]}» no está en base/salmos')

# ---------- Oficio de lectura y Hora intermedia ----------
SAL = {os.path.basename(f)[:-5] for f in glob.glob(os.path.join(B, 'salmos', '*.yaml'))}
def salmos_de(e):
    return [g['salmo'] for g in (e.get('salmodia') or [])] + list(e.get('salmos') or [])
for h in ('oficio', 'intermedia'):
    So, To, Sa = (leer(os.path.join(B, c, f'{h}.yaml')) or {} for c in ('salterio', 'tiempo', 'santoral'))
    falta(all(f'semana_{n}' in So and len(So[f'semana_{n}']) == 7 for n in range(1, 5)), f'salterio/{h}.yaml: faltan semanas o días')
    for capa, E in (('salterio', [e for w in So.values() for e in w.values()]), ('tiempo', To.values()), ('santoral', Sa.values())):
        for e in E:
            for x in salmos_de(e): falta(x in SAL, f'{capa}/{h}.yaml: el salmo «{x}» no está en base/salmos')
OI = leer(os.path.join(B, 'ordinario', 'intermedia.yaml'))
for hh in ('tercia', 'sexta', 'nona'):
    falta(len(OI['complementaria'][hh]) == 3, f'ordinario/intermedia.yaml: la salmodia complementaria de {hh} lleva tres salmos')
    for g in OI['complementaria'][hh]: falta(g['salmo'] in SAL, f'ordinario/intermedia.yaml: el salmo «{g["salmo"]}» no está en base/salmos')
falta(leer(os.path.join(B, 'ordinario', 'oficio.yaml')).get('te_deum'), 'ordinario/oficio.yaml: falta el Te Deum')
# cobertura: todos los días del calendario tienen Laudes completas (salterio + propio del tiempo)
cal = open(os.path.join(RAIZ, 'src', 'datos', 'calendario.js'), encoding='utf-8').read()
cal = json.loads(cal[cal.index('=') + 1:].rstrip().rstrip(';'))
tab, ix = cal['tabla'], {c: i for i, c in enumerate(cal['campos'])}
DIAS_L = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo']
def adviento(y):
    n = date(y, 12, 25); return n - timedelta(days=(n.weekday() + 1) % 7 or 7) - timedelta(weeks=3)
sin_propio, pendientes = set(), set()
d0 = date.fromisoformat(cal['desde'])
for k, r in enumerate(cal['dias']):
    f = d0 + timedelta(days=k); t, fer, sal = tab[r[ix['t']]], tab[r[ix['fer']]], r[ix['sal']]
    dia = DIAS_L[f.weekday()]
    y = f.year if f >= adviento(f.year) else f.year - 1
    claves = [fer] + ([f"{fer} ({'ABC'[(y - 2016) % 3]})"] if dia == 'domingo' else [])
    propio = {}
    for c in claves: propio.update(TL.get(c) or {})
    if t == 'Ordinario' and dia != 'domingo': continue
    if tab[r[ix['g']]] in ('Solemnidad', 'Fiesta'): continue   # propio del santoral (o celebración del Señor)
    if propio.get('pendiente'): pendientes.add(f'{fer}: {propio["pendiente"]}'); continue
    if not propio.get('oracion') and t not in ('Triduo',): sin_propio.add(fer)
falta(not sin_propio, f'tiempo/laudes.yaml: {len(sin_propio)} días del calendario sin oración propia: {sorted(sin_propio)}')

for x in sorted(pendientes): print('Pendiente (Laudes):', x)
# Himnos latinos recitados: cada verso con su traducción literal; latín con i; lo que nombra latinos_cuando.yaml existe
HLat = leer(os.path.join(B, 'himnos', 'latinos.yaml'))['himnos']
def _versos(t, donde):
    vs = t.split('\n')
    for l in vs:
        la, _, es = l.partition(' = ')
        falta(la.strip() and es.strip(), f'{donde}: verso sin traducción literal («latín = español»): «{l}»')
        falta(not re.search(r'[jJ]', la), f'{donde}: latín con j: «{la}»')
    return len(vs)
for k, h in HLat.items():
    falta(h.get('titulo') and h.get('estrofas'), f'himnos/latinos.yaml · {k}: falta el título o las estrofas')
    n = [_versos(e, f'himnos/latinos.yaml · {k}') for e in h.get('estrofas') or []]
    for c, v in (h.get('variantes') or {}).items():
        for i, e in v.items():
            falta(1 <= int(i) <= len(n) and _versos(e, f'himnos/latinos.yaml · {k} · {c}') == n[int(i) - 1], f'himnos/latinos.yaml · {k} · {c}: la estrofa {i} no corresponde')
_TD = leer(os.path.join(B, 'ordinario', 'oficio.yaml')).get('te_deum_latin') or {}
for parte in ('texto', 'final'):
    for e in _TD.get(parte) or []: _versos(e, f'ordinario/oficio.yaml · te_deum_latin · {parte}')
HC = leer(os.path.join(B, 'himnos', 'latinos_cuando.yaml'))
for g in ('tiempo', 'celebraciones', 'comunes', 'propios'):
    for t, horas in HC.get(g, {}).items():
        for h, v in horas.items():
            falta(h in ('visperas', 'visperas1', 'completas', 'oficio', 'laudes', 'tercia', 'sexta', 'nona'), f'himnos/latinos_cuando.yaml · {t}: hora desconocida «{h}»')
            for x in (v if isinstance(v, list) else [v]): falta(x in HLat, f'himnos/latinos_cuando.yaml · {t} · {h}: «{x}» no está en latinos.yaml')

if errores:
    print('La base tiene problemas:'); [print(' -', e) for e in errores]; sys.exit(1)
print(f'Base correcta: {len(salmos)} salmos y cánticos, Completas completas; Laudes: salterio de 4 semanas, {len(TL)} días con propio del tiempo, {len(SaL)} celebraciones; Vísperas: {len(TV)} días con propio, {len(SaV)} celebraciones.')
