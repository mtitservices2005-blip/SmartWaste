import assert from 'node:assert/strict';
import {
  normalizeLegalText, hashLegalDoc, parseLegalDoc, findPlaceholders,
  validateLegalDoc, REQUIRED_META, ESTADOS
} from '../scripts/legal-docs.mjs';

// Huella: CRLF, BOM y espacios finales no cambian la huella (Windows).
const a = hashLegalDoc('a\r\nb  \r\n');
assert.equal(a, hashLegalDoc('﻿a\nb\n'));
assert.equal(a, hashLegalDoc('a\nb'));
assert.match(a, /^[0-9a-f]{64}$/);
assert.notEqual(hashLegalDoc('a\nb'), hashLegalDoc('a\nc'));
assert.equal(hashLegalDoc('é'), hashLegalDoc('é'));
assert.equal(normalizeLegalText('x  \r\ny\r\n\r\n'), 'x\ny\n');

// Front matter.
assert.throws(() => parseLegalDoc('sin bloque', 'a.md'), /front-matter-missing:.*a\.md/);
assert.throws(() => parseLegalDoc('---\nid: x\n', 'a.md'), /front-matter-unclosed:.*a\.md/);
const p = parseLegalDoc('---\nid: x\nversion: 1.0\n---\ncuerpo');
assert.equal(p.meta.id, 'x');
assert.equal(p.meta.version, '1.0');
assert.ok(p.body.includes('cuerpo'));

// Placeholders.
assert.deepEqual(
  findPlaceholders('uno [[POR DEFINIR: correo]] dos [[POR DEFINIR: domicilio]]'),
  ['correo', 'domicilio']
);

// Validación.
const ok = { id: 'doc', titulo: 'T', version: '0.1', vigencia: '2026-12-10', estado: 'borrador', audiencia: 'público' };
const mk = (meta, body = 'texto') => ({ meta, body });
assert.deepEqual(validateLegalDoc(mk(ok, 'x [[POR DEFINIR: y]]'), 'doc.md'), []);
for (const k of REQUIRED_META) {
  const m = { ...ok }; delete m[k];
  assert.ok(validateLegalDoc(mk(m), 'doc.md').length > 0, `falta ${k}`);
}
assert.ok(validateLegalDoc(mk({ ...ok, version: '1' }), 'doc.md').length > 0);
assert.ok(validateLegalDoc(mk({ ...ok, vigencia: '10-12-2026' }), 'doc.md').length > 0);
assert.ok(validateLegalDoc(mk({ ...ok, estado: 'final' }), 'doc.md').length > 0);
assert.ok(validateLegalDoc(mk(ok), 'otro.md').length > 0);
for (const e of ['vigente', 'revisado']) {
  assert.ok(validateLegalDoc(mk({ ...ok, estado: e }, 'x [[POR DEFINIR: y]]'), 'doc.md').length > 0);
  assert.deepEqual(validateLegalDoc(mk({ ...ok, estado: e }), 'doc.md'), []);
}
assert.deepEqual(ESTADOS, ['borrador', 'revisado', 'vigente']);
// Marcadores mal escritos no pueden colarse en un documento revisado o vigente.
for (const malo of ['[[POR DEFINIR]]', '[[por definir: x]]', '[[POR DEFINIR: a]b]]']) {
  for (const e of ['borrador', 'revisado', 'vigente']) {
    assert.ok(validateLegalDoc(mk({ ...ok, estado: e }, `x ${malo} y`), 'doc.md').length > 0, `${malo} en ${e}`);
  }
}
// Un marcador dentro del front matter siempre es un problema.
assert.ok(validateLegalDoc(mk({ ...ok, audiencia: '[[POR DEFINIR: q]]' }), 'doc.md').length > 0);
console.log('legal-docs ok');
