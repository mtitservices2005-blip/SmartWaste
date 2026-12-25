// H5: ayuda contextual. Un icono "?" discreto abre en otra pestaña el artículo de la pantalla actual.
// Si la pantalla no tiene artículo (o el artículo no existe), el icono no aparece. Sin ventanas emergentes.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SCREEN_KEYS, screenKey, helpHrefFor, mountContextualHelp } from '../frontend/contextual-help.js';
import { renderRail } from '../frontend/components/rail.js';
import { buildAyuda } from '../scripts/build-ayuda.mjs';

// Qué pantalla es: mismas reglas que el riel (sin hash válido → resumen; #operaciones sin vista válida → mapa).
for (const [hash, key] of [['', 'resumen'], ['#resumen', 'resumen'], ['#foo', 'resumen'], ['#operaciones', 'operaciones/mapa'], ['#operaciones/rutas', 'operaciones/rutas'],
  ['#operaciones/zzz', 'operaciones/mapa'], ['#operaciones/basura', 'operaciones/basura'], ['#configuracion', 'configuracion'], ['#configuracion/otra', 'configuracion'], ['#ciudadania', 'ciudadania'], ['#__proto__', 'resumen']]) {
  assert.equal(screenKey(hash), key, hash);
}
const app = readFileSync('frontend/app.js', 'utf8');
const opsViews = [...app.match(/const OPS_VIEWS = \[([^\]]*)\]/)[1].matchAll(/'([a-z]+)'/g)].map((m) => `operaciones/${m[1]}`);
for (const v of opsViews) assert.ok(SCREEN_KEYS.includes(v), `SCREEN_KEYS conoce ${v} (OPS_VIEWS de app.js)`);

// Del mapa al enlace: relativo, solo ids seguros, sin heredar propiedades del prototipo.
const map = { 'operaciones/rutas': 'crear-y-dibujar-una-ruta', resumen: '../../evil', configuracion: 'a"b', 'operaciones/flota': 'registrar-camiones-y-conductores' };
assert.equal(helpHrefFor('#operaciones/rutas', map), './ayuda/crear-y-dibujar-una-ruta.html');
assert.equal(helpHrefFor('#resumen', map), null, 'id con ../ se descarta');
assert.equal(helpHrefFor('#configuracion', map), null, 'id con comillas se descarta');
assert.equal(helpHrefFor('#ciudadania', map), null, 'pantalla sin artículo → sin icono');
assert.equal(helpHrefFor('#resumen', null), null); assert.equal(helpHrefFor('#resumen', []), null); assert.equal(helpHrefFor('#resumen', 'x'), null);
assert.equal(helpHrefFor('#toString', { toString: 'x' }), null);

// El riel trae el icono oculto, junto al botón de tema; abre en otra pestaña.
const rail = renderRail({ hash: '' });
assert.match(rail, /<a [^>]*id="swHelp"[^>]*hidden/); assert.match(rail, /id="swHelp"[^>]*target="_blank"/); assert.match(rail, /id="swHelp"[^>]*rel="noopener"/);
assert.match(rail, /id="swHelp"[^>]*aria-label="Ayuda sobre esta pantalla"/);
assert.ok(rail.indexOf('id="swHelp"') < rail.indexOf('id="swThemeBtn"'));
assert.ok(!/id="swHelp"[^>]*href=/.test(rail), 'sin enlace hasta conocer la pantalla');

// Montaje: carga el mapa una vez, sigue los cambios de pantalla y no estorba si algo falla.
function fakeEnv(hash) {
  const attrs = new Map([['hidden', '']]);
  const el = { setAttribute: (k, v) => attrs.set(k, String(v)), removeAttribute: (k) => attrs.delete(k), hasAttribute: (k) => attrs.has(k), getAttribute: (k) => attrs.get(k) ?? null };
  const listeners = {};
  const win = { location: { hash }, addEventListener: (type, fn) => { listeners[type] = fn; } };
  const doc = { getElementById: (id) => (id === 'swHelp' ? el : null) };
  return { el, attrs, win, doc, go(next) { win.location.hash = next; listeners.hashchange?.(); } };
}
const okFetch = (body, calls = []) => async (url) => { calls.push(url); return { ok: true, json: async () => body }; };
const flush = () => new Promise((r) => setTimeout(r, 0));

let env = fakeEnv('#operaciones/rutas'); const calls = [];
await mountContextualHelp({ document: env.doc, window: env.win, fetchImpl: okFetch(map, calls) });
assert.deepEqual(calls, ['./ayuda/ayuda-map.json']);
assert.equal(env.attrs.get('href'), './ayuda/crear-y-dibujar-una-ruta.html'); assert.equal(env.el.hasAttribute('hidden'), false);
env.go('#ciudadania'); assert.equal(env.el.hasAttribute('hidden'), true, 'sin artículo se oculta'); assert.equal(env.el.hasAttribute('href'), false);
env.go('#operaciones/flota'); assert.equal(env.attrs.get('href'), './ayuda/registrar-camiones-y-conductores.html'); assert.equal(env.el.hasAttribute('hidden'), false);
assert.equal(calls.length, 1, 'el mapa se pide una sola vez');

for (const bad of [async () => { throw new Error('sin red'); }, async () => ({ ok: false, status: 404, json: async () => ({}) }), async () => ({ ok: true, json: async () => { throw new Error('json'); } }), async () => ({ ok: true, json: async () => null })]) {
  env = fakeEnv('#operaciones/rutas'); await mountContextualHelp({ document: env.doc, window: env.win, fetchImpl: bad });
  assert.equal(env.el.hasAttribute('hidden'), true); assert.equal(env.el.hasAttribute('href'), false);
}
await mountContextualHelp({ document: { getElementById: () => null }, window: { location: { hash: '' }, addEventListener() {} }, fetchImpl: okFetch(map) }); // sin riel: no falla
assert.match(readFileSync('frontend/shell.js', 'utf8'), /mountContextualHelp/, 'el riel monta la ayuda contextual');

// Compilación: ayuda-map.json sale a /ayuda solo con artículos que existen; en el paquete sin internet no se incluye.
const src = mkdtempSync(join(tmpdir(), 'ayuda-src-')); const out = mkdtempSync(join(tmpdir(), 'ayuda-out-')); const off = mkdtempSync(join(tmpdir(), 'ayuda-off-'));
writeFileSync(join(src, '_config.json'), JSON.stringify({ soporte: { email: 'a@b.do' } }));
writeFileSync(join(src, 'uno.md'), '---\nid: uno\ntitulo: Uno\nseccion: 1\naudiencia: todos\nlectura: 1\nversion_app: 1.0.4\nactualizado: 2026-12-25\n---\nHola.\n');
writeFileSync(join(src, 'ayuda-map.json'), JSON.stringify({ resumen: 'uno', configuracion: 'no-existe' }));
buildAyuda({ srcDir: src, outDir: out });
assert.deepEqual(JSON.parse(readFileSync(join(out, 'ayuda-map.json'), 'utf8')), { resumen: 'uno' }, 'el artículo inexistente se descarta');
buildAyuda({ srcDir: src, outDir: off, offline: true });
assert.ok(!existsSync(join(off, 'ayuda-map.json')), 'el paquete offline no lleva mapa');
writeFileSync(join(src, 'ayuda-map.json'), '{no es json');
assert.throws(() => buildAyuda({ srcDir: src, outDir: mkdtempSync(join(tmpdir(), 'ayuda-bad-')) }), /ayuda-map\.json/);

// El mapa real: pantallas válidas y artículos que existen (si falta uno, el icono simplemente no saldría).
const real = JSON.parse(readFileSync('docs/ayuda/ayuda-map.json', 'utf8'));
const articles = new Set(readdirSync('docs/ayuda').filter((f) => f.endsWith('.md')).map((f) => f.replace(/\.md$/, '')));
for (const [screen, id] of Object.entries(real)) { assert.ok(SCREEN_KEYS.includes(screen), `pantalla desconocida en el mapa: ${screen}`); assert.ok(articles.has(id), `artículo inexistente para ${screen}: ${id}`); }
assert.ok(Object.keys(real).length >= 5);
assert.match(readFileSync('frontend/styles/shell.css', 'utf8'), /max-width: 820px[\s\S]*sw-rail__link \{ min-width: 38px/, 'riel móvil: los 8 controles caben a 360px');
console.log('ayuda-contextual ok');
