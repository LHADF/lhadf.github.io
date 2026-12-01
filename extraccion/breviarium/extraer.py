#!/usr/bin/env python3
"""Extrae las piezas litúrgicas de las páginas diarias de Breviarium.info.

Uso: python3 extraer.py <carpeta_dias> <salida.jsonl>

Cada página (fecha, hora a, celebración k) se divide en:
  sección  -> encabezado rojo en mayúsculas (HYMNUS, PSALMODIA, ORATIO...)
  pieza    -> dentro de cada sección: antífonas, salmos/cánticos (con su
              archivo de obsah), y el resto del bloque; los sub-encabezados
              («Vel:», «Tempore paschali:»...) separan alternativas.
Salida: una línea JSON por pieza y aparición, con su procedencia.
"""
import html as H
import json
import os
import re
import sys

HORA = {1: 'INVITATORIUM', 2: 'OFFICIUM LECTIONIS', 3: 'LAUDES', 4: 'TERTIA',
        5: 'SEXTA', 6: 'NONA', 7: 'VESPERAE', 8: 'COMPLETORIUM',
        9: 'I VESPERAE', 12: 'VIGILIAE'}

RE_NOMBRE = re.compile(r'(\d{4}-\d\d-\d\d)_a(\d+)_k(.*)\.html$')
RE_HEAD = re.compile(r'<font color=[\"\']#FF0000[\"\']><font size=-1>(.*?)</font></font>', re.S)
RE_ANT = re.compile(
    r'<p><b><font color=[\"\']#FF0000[\"\']>((?:Ant\.[^<]*)|(?:Ad (?:Benedictus|Magnificat|Nunc dimittis)[^<]*))</font>(?:</b>)?\s*(?:<b>)?')
RE_PSALM = re.compile(r'<center>\s*(?:<p>)?\s*(?:<b>)?\s*<font color=[\"\']#FF0000[\"\']>((?:Psalmus|Canticum)[^<]*)</font>\s*(?:</b>)?(.*?)</center>', re.S)
RE_PSALM2 = re.compile(r'<p align="center"><font color=[\"\']#FF0000[\"\']><b>((?:Psalmus|Canticum)[^<]*)</b>(.*?)</p>', re.S)
RE_PARS = re.compile(r'<center><b><font color=[\"\']#FF0000[\"\']>\s*([IVX]+)\s*(?:<sup>.*?</sup>)?\s*</font></b></center>', re.S)
RE_CEV = re.compile(r'<p><center><font color=[\"\']#FF0000[\"\']>([^<]*)</font></center></p>')
RE_FIN_ANT = re.compile(r'<p\b|<center>|<div|<br>\s*<font color=[\"\']#FF0000[\"\']><font size=-1>')
RE_OBSAH = re.compile(r'/obsah/([\w.-]+?)\.htm')


def texto(frag):
    s = re.sub(r'<(script|style)\b.*?</\1>', '', frag, flags=re.S)
    s = re.sub(r'<br\s*/?>|</p>|<p[^>]*>|</div>|<div[^>]*>|</center>|<center>', '\n', s)
    s = re.sub(r'<[^>]+>', '', s)
    s = H.unescape(s).replace('\xa0', ' ')
    lineas = [re.sub(r'[ \t]+', ' ', l).strip() for l in s.split('\n')]
    return '\n'.join(l for l in lineas if l)


def limpio(frag):
    """HTML mínimo y estable: sin espacios de sangría ni enlaces internos."""
    s = re.sub(r'<sup><a [^>]*></a></sup>', '', frag)
    s = re.sub(r'\s+', ' ', s)
    return s.strip()


def es_mayor(t):
    t = t.strip()
    return bool(t) and t == t.upper() and re.search('[A-Z]', t) and not t.startswith('(')


def cabecera(s):
    h1 = re.search(r'<h1>(.*?)</h1>', s, re.S)
    partes = [texto(x) for x in re.split(r'<br\s*/?>', h1.group(1))] if h1 else []
    nota = re.search(r'</h1>\s*<br><font size=-1>(.*?)</font>', s, re.S)
    hora = re.search(r'<center>\s*(AD [^<]*)(?:<p>([^<]*))?</center>(?:</p>)?', s)
    ini = hora.end() if hora else 0
    if not nota:
        nota = re.match(r'\s*<br><font size=-1>(.*?)</font>\s*(?:<br>\s*)?(?:<p><center></center></p>)?', s[ini:], re.S)
        if nota:
            ini += nota.end()
    return {
        'fecha_txt': partes[0] if partes else '',
        'celebracion': ' / '.join(partes[1:]) if len(partes) > 1 else '',
        'nota': texto(nota.group(1)) if nota else '',
        'titulo_hora': hora.group(1).strip() if hora else '',
        'dia_hora': (hora.group(2) or '').strip() if hora else '',
    }, ini


def piezas_de_seccion(seccion, cuerpo):
    """Divide el cuerpo de una sección en piezas tipificadas."""
    # Marcar cortes: sub-encabezados, antífonas y salmos
    cortes = []
    for m in RE_HEAD.finditer(cuerpo):
        cortes.append((m.start(), m.end(), 'SUB', texto(m.group(1))))
    for m in RE_ANT.finditer(cuerpo):
        cortes.append((m.start(), m.end(), 'ANT', m.group(1).strip()))
    for m in RE_PSALM.finditer(cuerpo):
        ob = RE_OBSAH.search(m.group(2))
        cortes.append((m.start(), m.end(), 'PSALM',
                       (m.group(1).strip(), texto(m.group(2)), ob.group(1) if ob else '')))
    for m in RE_PSALM2.finditer(cuerpo):
        cortes.append((m.start(), m.end(), 'PSALM', (m.group(1).strip(), texto(m.group(2)), '')))
    for m in RE_PARS.finditer(cuerpo):
        cortes.append((m.start(), m.end(), 'PARS', m.group(1)))
    for m in RE_CEV.finditer(cuerpo):
        cortes.append((m.start(), m.start(), 'CEV', texto(m.group(1))))
    cortes.sort()
    out = []
    alternativa = ''
    pos = 0

    ultimo = {}

    def resto(a, b):
        frag = cuerpo[a:b]
        t = texto(frag)
        if not t:
            return
        if ultimo and re.match(r'\d', t):          # sigue el salmo tras una antífona intercalada
            out.append({**ultimo, 'etiqueta': ultimo['etiqueta'] + ' (cont.)',
                        'texto': t, 'html': limpio(frag)})
        elif re.match(r'V\.\s', t) and seccion in ('PSALMODIA', 'INTRODUCTIO'):
            out.append({'tipo': 'VERSUS', 'seccion': seccion, 'etiqueta': '', 'alternativa': alternativa,
                        'texto': t, 'html': limpio(frag)})
        else:
            out.append({'tipo': seccion, 'etiqueta': '', 'alternativa': alternativa,
                        'texto': t, 'html': limpio(frag)})

    for i, (a, b, tipo, val) in enumerate(cortes):
        fin = cortes[i + 1][0] if i + 1 < len(cortes) else len(cuerpo)
        if a > pos:
            resto(pos, a)
        if tipo == 'SUB':
            pos = b
            # alternativa de una antífona recién leída («Vel, præsertim in cantu:»):
            # solo esa antífona lleva la marca; lo que sigue no es alternativa
            if out and out[-1]['tipo'] == 'ANTIPHONA' and '_fin' in out[-1] \
                    and not texto(cuerpo[out[-1]['_fin']:a]):
                m = RE_FIN_ANT.search(cuerpo, b, fin)
                e = m.start() if m else fin
                out.append({'tipo': 'ANTIPHONA', 'seccion': seccion, 'etiqueta': out[-1]['etiqueta'],
                            'alternativa': val, 'texto': texto(cuerpo[b:e]),
                            'html': limpio(cuerpo[b:e]), '_fin': e})
                pos = e
            else:
                alternativa = val
            continue
        if tipo == 'CEV':
            out.append({'tipo': seccion, 'etiqueta': val, 'alternativa': alternativa,
                        'texto': texto(cuerpo[a:fin]), 'html': limpio(cuerpo[a:fin])})
            pos = fin
            continue
        if tipo == 'ANT':
            # la antífona termina en el próximo párrafo o sub-encabezado
            m = RE_FIN_ANT.search(cuerpo[b:fin])
            e = b + (m.start() if m else fin - b)
            out.append({'tipo': 'ANTIPHONA', 'seccion': seccion, 'etiqueta': val,
                        'alternativa': alternativa, 'texto': texto(cuerpo[b:e]),
                        'html': limpio(cuerpo[b:e]), '_fin': e})
            pos = e
        elif tipo == 'PARS':
            # «Psalmus 16 (17)» con solo título y epígrafe, seguido de «I»: se fusiona con la parte
            previo_vacio = out and out[-1]['tipo'] in ('PSALMUS', 'CANTICUM') and ultimo \
                and out[-1]['etiqueta'] == ultimo.get('etiqueta') and not re.search(r'^\d', out[-1]['texto'], re.M)
            if previo_vacio:
                epi = out.pop()['texto']
                ultimo['subtitulo'] = (ultimo.get('subtitulo', '') + '\n' + epi).strip()
            base = dict(ultimo) if ultimo else {'tipo': 'PSALMUS', 'seccion': seccion, 'etiqueta': '?',
                                               'subtitulo': '', 'obsah': '', 'alternativa': alternativa}
            base['etiqueta'] = re.sub(r' (?:[IVX]+|\(cont\.\))$', '', base['etiqueta']) + ' ' + val
            base.update({'texto': texto(cuerpo[b:fin]), 'html': limpio(cuerpo[b:fin])})
            out.append(base); ultimo.clear(); ultimo.update({k: v for k, v in base.items() if k not in ('texto', 'html')})
            pos = fin
        else:
            titulo, sub, ob = val
            p = {'tipo': 'PSALMUS' if titulo.startswith('Psalmus') else 'CANTICUM',
                 'seccion': seccion, 'etiqueta': titulo, 'subtitulo': sub,
                 'obsah': ob, 'alternativa': alternativa}
            ultimo.clear(); ultimo.update(p)
            out.append({**p, 'texto': texto(cuerpo[b:fin]), 'html': limpio(cuerpo[b:fin])})
            pos = fin
    if pos < len(cuerpo):
        resto(pos, len(cuerpo))
    for p in out:
        p.setdefault('seccion', seccion)
        p.pop('_fin', None)
    return out


def procesar(ruta):
    m = RE_NOMBRE.search(os.path.basename(ruta))
    fecha, a, k = m.group(1), int(m.group(2)), m.group(3)
    s = open(ruta, encoding='utf-8').read()
    i = s.find("<div class='eight columns'>")
    s = s[i:]
    s = re.sub(r'<(script|style)\b.*?</\1>', '', s, flags=re.S)
    s = re.sub(r'<!--.*?-->', '', s, flags=re.S)   # lo que el sitio esconde (Te Deum, «Allelúia» fuera de Pascua…)
    s = re.sub(r'<([a-zA-Z/][^>]*)>', lambda m: '<' + re.sub(r'\s+', ' ', m.group(1)) + '>', s)   # etiquetas partidas en dos renglones
    s = re.sub(r'<font size=-1 color=(["\'])#FF0000\1>(.*?)</font>', r'<font color="#FF0000"><font size=-1>\2</font></font>', s, flags=re.S)
    f = s.find("<p class=pouzetisk style='margin:40")
    if f > 0:
        s = s[:f]
    cab, ini = cabecera(s)
    s = s[ini:]
    # Secciones por encabezados mayores
    mayores = [(m.start(), m.end(), texto(m.group(1))) for m in RE_HEAD.finditer(s)
               if es_mayor(texto(m.group(1)))]
    bloques = [(0, 'INTRODUCTIO', 0)] + [(b, t, a0) for a0, b, t in mayores]
    piezas = []
    for j, (b, nombre, _) in enumerate(bloques):
        fin = bloques[j + 1][2] if j + 1 < len(bloques) else len(s)
        for n, p in enumerate(piezas_de_seccion(nombre, s[b:fin])):
            p.update({'fecha': fecha, 'a': a, 'hora': HORA.get(a, str(a)), 'k': k,
                      'orden': len(piezas), **cab})
            piezas.append(p)
    return piezas


def main(carpeta, salida):
    n = 0
    with open(salida, 'w', encoding='utf-8') as out:
        for r, _, fs in sorted(os.walk(carpeta)):
            for f in sorted(fs):
                if RE_NOMBRE.search(f):
                    for p in procesar(os.path.join(r, f)):
                        out.write(json.dumps(p, ensure_ascii=False) + '\n')
                        n += 1
    print(n, 'piezas')


if __name__ == '__main__':
    main(*sys.argv[1:3])
