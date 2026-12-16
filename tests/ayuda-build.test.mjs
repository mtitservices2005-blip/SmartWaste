// H4: generador del centro de ayuda (páginas, índice sin JavaScript, buscador, validaciones, paquete sin internet).
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { buildAyuda } from '../scripts/build-ayuda.mjs';

const tmp = () => mkdtempSync(join(tmpdir(), 'ayuda-'));
const art = (id, extra = {}, body = 'Texto de prueba.') => {
  const meta = { id, titulo: id, seccion: '1', audiencia: 'todos', lectura: '2', version_app: '1.0.4', actualizado: '2026-12-13', ...extra };
  return `---\n${Object.entries(meta).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n${body}\n`;
};
function fixtures(files) {
  const dir = tmp();
  writeFileSync(join(dir, '_config.json'), JSON.stringify({ soporte: { email: 'ayuda@ejemplo.do' } }));
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
  return dir;
}
const base = () => fixtures({
  'elegir-contrasena.md': art('elegir-contrasena', { titulo: 'Elegir contraseña' }, 'Mira también [crear una ruta](./crear-ruta).'),
  'crear-ruta.md': art('crear-ruta', { titulo: 'Crear una ruta', seccion: '3', audiencia: 'administrador' }),
  'iniciar-ruta.md': art('iniciar-ruta', { titulo: 'Iniciar ruta', seccion: '6', audiencia: 'conductor' }, 'Texto.')
});
const read = (dir, f) => readFileSync(join(dir, f), 'utf8');
const hrefs = (html) => [...html.matchAll(/(?:href|src)="([^"]*)"/g)].map((m) => m[1]);

// Páginas e índice sin JavaScript
{
  const out = tmp();
  const { articles } = buildAyuda({ srcDir: base(), outDir: out });
  assert.deepEqual([...articles].sort(), ['crear-ruta', 'elegir-contrasena', 'iniciar-ruta']);
  for (const id of articles) assert.ok(existsSync(join(out, `${id}.html`)), `${id}.html`);
  const index = read(out, 'index.html');
  for (const t of ['Elegir contraseña', 'Crear una ruta', 'Iniciar ruta']) assert.ok(index.includes(t), `índice lista ${t}`);
  assert.match(index, /<html lang="es">/);
  assert.match(index, /prefers-color-scheme: dark/);
  const page = read(out, 'elegir-contrasena.html');
  assert.match(page, /href="\.\/crear-ruta\.html"/);
  assert.match(page, /Volver al centro de ayuda/);
  assert.match(page, /¿Sigues con el problema\?/);
  assert.match(page, /mailto:ayuda@ejemplo\.do\?subject=Ayuda%20SmartWaste%3A%20Elegir%20contrase%C3%B1a/);
  assert.ok(existsSync(join(out, 'search-index.json')));
  assert.ok(existsSync(join(out, 'ayuda.js')));
  for (const f of readdirSync(out)) {
    const text = read(out, f);
    assert.ok(!/analytics|gtag|googletagmanager/i.test(text), `${f} sin analítica`);
    assert.ok(!/<script[^>]+src="http/i.test(text), `${f} sin scripts externos`);
  }
}

// README.md y los archivos que empiezan con _ no son artículos
{
  const out = tmp();
  const { articles } = buildAyuda({ srcDir: fixtures({ 'README.md': '# Notas para quien edita', '_borrador.md': 'sin front matter', 'a.md': art('a') }), outDir: out });
  assert.deepEqual(articles, ['a']);
}

// Validaciones: todos los problemas juntos y con el nombre del archivo
{
  const dir = fixtures({
    'uno.md': art('otro-id'),
    'dos.md': '---\nid: dos\ntitulo: Dos\n---\ncuerpo',
    'tres.md': art('tres', {}, 'Ver [esto](./no-existe).'),
    'cuatro.md': art('cuatro', {}, '[x](javascript:alert(1))')
  });
  assert.throws(() => buildAyuda({ srcDir: dir, outDir: tmp() }), (e) => ['uno.md', 'dos.md', 'tres.md', 'cuatro.md', 'no-existe'].every((s) => e.message.includes(s)));
}
assert.throws(() => buildAyuda({ srcDir: mkdtempSync(join(tmpdir(), 'ayuda-')), outDir: tmp() }), /_config\.json/);

// Audiencia, sección y paquete sin internet (Review Focus 4)
{
  const out = tmp();
  const { articles } = buildAyuda({ srcDir: base(), outDir: out, audiences: ['conductor', 'todos'], sections: [6], offline: true });
  assert.deepEqual(articles, ['iniciar-ruta']);
  assert.ok(!existsSync(join(out, 'crear-ruta.html')));
  assert.ok(!existsSync(join(out, 'search-index.json')));
  for (const f of readdirSync(out).filter((n) => n.endsWith('.html'))) {
    for (const h of hrefs(read(out, f))) assert.ok(!/^(https?:|\/)/i.test(h), `${f}: enlace no relativo ${h}`);
  }
  const ctx = {};
  vm.runInNewContext(read(out, 'ayuda.js'), ctx);
  assert.equal(ctx.AYUDA_INDEX.length, 1);
}
// Un artículo del paquete del conductor no puede enlazar a uno excluido
assert.throws(() => buildAyuda({
  srcDir: fixtures({
    'a.md': art('a', { seccion: '6', audiencia: 'conductor' }, 'Ver [b](./b).'),
    'b.md': art('b', { seccion: '3', audiencia: 'administrador' })
  }),
  outDir: tmp(), audiences: ['conductor', 'todos'], sections: [6], offline: true
}), /a\.md.*b/s);

// Buscador (Review Focus 2)
{
  const out = tmp();
  buildAyuda({ srcDir: base(), outDir: out });
  const ctx = {};
  vm.runInNewContext(read(out, 'ayuda.js'), ctx);
  const index = JSON.parse(read(out, 'search-index.json'));
  const search = (q) => [...ctx.AyudaSearch.searchArticles(index, q)];
  assert.deepEqual(search('contrasena'), ['elegir-contrasena']);
  assert.deepEqual(search('CONTRASEÑA'), ['elegir-contrasena']);
  assert.equal(search('').length, 3);
  assert.deepEqual(search('(*\\'), []);
  assert.deepEqual(search('ruta').sort(), ['crear-ruta', 'elegir-contrasena', 'iniciar-ruta']);
  assert.equal(search('ruta')[0] === 'elegir-contrasena', false, 'las coincidencias en el título van primero');
}

console.log('ayuda-build ok');
