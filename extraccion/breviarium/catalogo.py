#!/usr/bin/env python3
"""Arma el catálogo de piezas únicas a partir de la salida de extraer.py.

Uso: python3 catalogo.py <piezas.jsonl> <catalogo.jsonl>

Una pieza es única por (tipo, texto). Cada entrada guarda:
  id, tipo, seccion(es), etiqueta(s), subtitulo, alternativa(s), texto, html,
  n (apariciones), horas, celebraciones y la lista compacta de apariciones
  [fecha, a, k, orden] para rastrear de dónde sale cada texto.
"""
import collections
import hashlib
import json
import sys

PREF = {'ANTIPHONA': 'ANT', 'PSALMUS': 'PS', 'CANTICUM': 'CANT', 'HYMNUS': 'HYM',
        'LECTIO BREVIS': 'LB', 'LECTIO PRIOR': 'L1', 'LECTIO ALTERA': 'L2',
        'RESPONSORIUM': 'RESP', 'RESPONSORIUM BREVE': 'RB', 'ORATIO': 'OR',
        'PRECES': 'PREC', 'VERSUS': 'V', 'INTRODUCTIO': 'INTRO'}


def main(entrada, salida):
    grupos = collections.OrderedDict()
    for linea in open(entrada, encoding='utf-8'):
        p = json.loads(linea)
        grupos.setdefault((p['tipo'], p['texto']), []).append(p)
    out = []
    for (tipo, txt), ps in grupos.items():
        h = hashlib.sha1((tipo + '\n' + txt).encode()).hexdigest()[:8]
        cnt = lambda campo: [v for v, _ in collections.Counter(p.get(campo, '') for p in ps).most_common() if v]
        out.append({
            'id': f"{PREF.get(tipo, 'X')}-{h}",
            'tipo': tipo,
            'secciones': cnt('seccion'),
            'etiquetas': cnt('etiqueta'),
            'subtitulo': next((p['subtitulo'] for p in ps if p.get('subtitulo')), ''),
            'obsah': next((p['obsah'] for p in ps if p.get('obsah')), ''),
            'alternativas': cnt('alternativa'),
            'texto': txt,
            'html': ps[0]['html'],
            'n': len(ps),
            'horas': cnt('hora'),
            'celebraciones': cnt('celebracion')[:50],
            'apariciones': [[p['fecha'], p['a'], p['k'], p['orden']] for p in ps],
        })
    out.sort(key=lambda e: (e['tipo'], -e['n']))
    with open(salida, 'w', encoding='utf-8') as f:
        for e in out:
            f.write(json.dumps(e, ensure_ascii=False) + '\n')
    print(len(out), 'piezas únicas')


if __name__ == '__main__':
    main(*sys.argv[1:3])
