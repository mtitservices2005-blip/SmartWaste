// H4: biblioteca de artículos de ayuda (front matter, Markdown seguro, búsqueda sin tildes).
import assert from 'node:assert/strict';
import { normalizeText, parseArticle, validateArticle, markdownToHtml, searchNormalize } from '../scripts/ayuda-lib.mjs';

const META = { id: 'a', titulo: 'Título', seccion: '1', audiencia: 'todos', lectura: '2', version_app: '1.0.4', actualizado: '2026-12-13' };
const raw = (meta, body = 'Texto.') => `---\n${Object.entries(meta).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n${body}\n`;

// Front matter
const parsed = parseArticle(raw(META, '## Hola\n\nTexto'), 'a.md');
assert.equal(parsed.meta.titulo, 'Título');
assert.match(parsed.body, /## Hola/);
assert.throws(() => parseArticle('sin front matter', 'a.md'), /front-matter-missing: a\.md/);
assert.throws(() => parseArticle('---\nid: a\nsin cierre', 'a.md'), /front-matter-unclosed: a\.md/);
assert.throws(() => parseArticle('', 'a.md'), /front-matter-missing: a\.md/);
assert.equal(parseArticle(raw({ ...META, titulo: 'Con: dos puntos' }), 'a.md').meta.titulo, 'Con: dos puntos');

// Validación: un caso por problema
const ok = (m) => validateArticle({ meta: m, body: 'x' }, 'a.md');
assert.deepEqual(ok(META), []);
for (const key of Object.keys(META)) {
  const { [key]: _omit, ...rest } = META;
  assert.ok(ok(rest).some((p) => p.includes('a.md') && p.includes(key)), `falta ${key}`);
}
assert.ok(ok({ ...META, id: 'otro' }).some((p) => p.includes('id')));
assert.ok(ok({ ...META, seccion: '11' }).some((p) => p.includes('seccion')));
assert.ok(ok({ ...META, seccion: '0' }).some((p) => p.includes('seccion')));
assert.ok(ok({ ...META, audiencia: 'rey' }).some((p) => p.includes('audiencia')));
assert.ok(ok({ ...META, lectura: '2.5' }).some((p) => p.includes('lectura')));
assert.ok(ok({ ...META, actualizado: '13/12/2026' }).some((p) => p.includes('actualizado')));

// Markdown seguro (Review Focus 1)
assert.ok(!markdownToHtml('<script>x</script>').includes('<script'));
assert.ok(!markdownToHtml('a <img src=x onerror=alert(1)> b').includes('<img'));
assert.throws(() => markdownToHtml('[x](javascript:alert(1))'), /enlace-no-permitido/);
assert.throws(() => markdownToHtml('[x](data:text/html,hola)'), /enlace-no-permitido/);
assert.match(markdownToHtml('[x](./otro)'), /href="\.\/otro\.html"/);
assert.match(markdownToHtml('[x](https://mtitservices.net)'), /href="https:\/\/mtitservices\.net"/);
assert.match(markdownToHtml('[x](mailto:a@b.co)'), /href="mailto:a@b\.co"/);
assert.match(markdownToHtml('[x](#paso-2)'), /href="#paso-2"/);

// Estructura
assert.match(markdownToHtml('## Título\n\nTexto **fuerte** y `código`.'), /<h2>Título<\/h2>\s*<p>Texto <strong>fuerte<\/strong> y <code>código<\/code>\.<\/p>/);
assert.match(markdownToHtml('- uno\n- dos'), /<ul>\s*<li>uno<\/li>\s*<li>dos<\/li>\s*<\/ul>/);
assert.match(markdownToHtml('1. uno\n2. dos'), /<ol>\s*<li>uno<\/li>\s*<li>dos<\/li>\s*<\/ol>/);
const table = markdownToHtml('| A | B |\n| --- | --- |\n| 1 | 2 |');
assert.match(table, /<table>/);
assert.match(table, /<th>A<\/th>/);
assert.match(table, /<td>2<\/td>/);

// Una línea que empieza con | pero no es tabla es un párrafo (no debe quedarse en un ciclo)
assert.match(markdownToHtml('| solo una barra'), /<p>\| solo una barra<\/p>/);

// CRLF y BOM (Review Focus 5)
const lf = '## T\n\nTexto con tilde: á\n\n- a\n- b\n';
assert.equal(markdownToHtml('﻿' + lf.replace(/\n/g, '\r\n')), markdownToHtml(lf));
assert.equal(normalizeText('﻿a\r\nb'), 'a\nb');
assert.equal(normalizeText('é'), 'é');
assert.deepEqual(parseArticle('﻿' + raw(META).replace(/\n/g, '\r\n'), 'a.md').meta, parseArticle(raw(META), 'a.md').meta);

// Búsqueda
assert.equal(searchNormalize('Contraseña  OLVIDADA'), 'contrasena olvidada');
assert.equal(searchNormalize(''), '');

console.log('ayuda-lib ok');
