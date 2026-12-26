// Nota de la clave (src/nota.js): qué altura da cada pieza
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../src/nota.js', import.meta.url), 'utf8');
const ctx = { module: { exports: {} } };
vm.runInNewContext(src.slice(0, src.indexOf('// Guarda en cada renglón')), ctx);
const N = ctx.module.exports;

test('la cuerda sale del modo cuando la pieza termina en su final', () => {
  assert.equal(N.cuerda([50, 57, 55, 50], 1), 57);   // re → la
  assert.equal(N.cuerda([50, 53, 50], 2), 53);       // re → fa
  assert.equal(N.cuerda([52, 60, 52], 3), 60);       // mi → do
  assert.equal(N.cuerda([55, 62, 55], 7), 62);       // sol → re
});
test('final transportada (Alma simple) y piezas que terminan fuera de la final (En clara vox)', () => {
  assert.equal(N.cuerda([48, 52, 55, 60, 48], 5), 55);         // do → sol
  assert.equal(N.cuerda([53, 57, 60, 50, 57, 48, 57], 1), 57); // la, pero sin nada arriba: la cuerda es la
});
test('si termina en otra nota o no hay modo, la más repetida', () => {
  assert.equal(N.cuerda([55, 57, 60, 60, 60, 57], 3), 60);
  assert.equal(N.cuerda([57, 60, 60, 60, 59], 0), 60);
});
test('la cuerda suena en La y se corre de a medio tono, hasta una quinta', () => {
  assert.equal(N.real(60, 60, 0), 57); assert.equal(N.hz(57), 220);
  assert.equal(N.nombre(N.real(55, 60, 0)), 'Mi');
  assert.equal(N.nombre(N.real(60, 60, 1)), 'Si♭');
  assert.equal(N.alt(99), 7); assert.equal(N.alt(undefined), 0);
});

test('la cuerda repetida se abrevia a tres pulsos; en himnos y antífonas, no', () => {
  const sec = [[55, 1, 0, 1, 0], ...[2, 3, 4, 5, 6].map(k => [60, 1, 0, k, 0]), [62, 1, 0, 7, 0], [60, 2, 0, 8, 0], [null, 1, 0]];
  const f = a => N.pasos(sec, a).map(p => `${p.h}:${p.d}`).join(' ');
  assert.equal(f(true), '55:1 60:1 60:1 60:1 62:1 60:2 null:1');
  assert.equal(f(false), '55:1 60:1 60:1 60:1 60:1 60:1 62:1 60:2 null:1');
  assert.equal(N.pasos(sec, true)[1].luz.length, 5);
});

test('la entonación llega hasta el asterisco', () => {
  const g = readFileSync(new URL('../base/gregoriano/salva-nos.gabc', import.meta.url), 'utf8');
  assert.equal(N.hastaAsterisco(g), 4);   // SAlva nos: sol, la-do, do
  assert.equal(N.hastaAsterisco('%%(c4) A(g)men.(h)'), 0);
});
test('apagada por defecto; la altura no se cambia arrastrando (Juana, 24/12/2026)', () => {
  assert.ok(!/notaClave===false/.test(src));
  const mueve = src.slice(src.indexOf("addEventListener('pointermove'"), src.indexOf("addEventListener('pointerup'"));
  assert.ok(!/ponerAltura/.test(mueve));
});

test('en los salmos se escucha solo hasta la flexa o el metro (Juana, 26/12/2026)', () => {
  const sec = [[55, 1, 0], [60, 1, 0], [57, 1, 0], [null, .5, 0], [60, 1, 1], [62, 2, 1], [null, 1.6, 1], [60, 1, 2], [55, 2, 2]];
  assert.equal(N.primeraPausa(sec, 0), 3); assert.equal(N.primeraPausa(sec, 4), 6); assert.equal(N.primeraPausa(sec, 7), 9);
  assert.match(src, /salmo:\{[^}]*solo:true/); assert.ok(!/cantico:\{[^}]*solo/.test(src));
});
