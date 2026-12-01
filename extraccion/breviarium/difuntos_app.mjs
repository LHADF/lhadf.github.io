// Salmos (claves de base/salmos) que arma la app en cada hora del Oficio de difuntos, en orden.
// Necesita src/carga/ (correr antes python3 tools/armar.py). Uso: node extraccion/breviarium/difuntos_app.mjs SALIDA.json
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';
const R = new URL('../../src/', import.meta.url);
const ctx = { window: {}, console }; ctx.window.window = ctx.window;
for (const f of ['datos/base.js', 'datos/calendario.js', 'completas.js', 'carga/laudes.js', 'carga/visperas.js', 'carga/oficio.js', 'carga/intermedia.js', 'laudes.js', 'horas.js'])
  vm.runInNewContext(readFileSync(new URL(f, R), 'utf8'), ctx);
const W = ctx.window, CP = W.Completas, sel = { cal: '', dia: {} }, f = '2027-07-13';   // un día cualquiera del tiempo ordinario
CP._.modo.difuntos = true;
const arm = { oficio: () => W.Oficio.armar(f, sel), laudes: () => W.Laudes.armar(f, sel), tercia: () => W.Tercia.armar(f, sel, {}),
  sexta: () => W.Sexta.armar(f, sel, {}), nona: () => W.Nona.armar(f, sel, {}), visperas: () => W.Visperas.armar(f, sel) };
const out = {};
for (const [h, fn] of Object.entries(arm)) out[h] = fn().secciones.filter(s => s.k === 'salmo').map(s => s.id);
writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
