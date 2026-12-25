// H3 / Tarea 5: constancia de aceptación imprimible (HTML autocontenido, todo escapado).
import assert from 'node:assert/strict';
import { buildReceiptHtml } from '../shared/legal-receipt.js';

const h = (c) => c.repeat(64);
const records = [
  { id: 'r1', document_id: 'acuerdo-tratamiento-datos', document_version: '0.1', document_sha256: h('a'), template_sha256: h('b'), record_hash: h('c'), prev_hash: null,
    signer_name: 'Ana <b>Pérez</b>', signer_role: 'Alcaldesa & "jefa"', email: 'ana@ls.do', accepted_at: '2026-12-23T15:00:00.000Z', auth_method: 'password', ip: '10.0.0.9', user_agent: 'UA/1',
    rendered_data: { nombre_oficial: 'Laguna <Salada>', domicilio: 'Calle 1', representante_nombre: 'Ana', representante_cargo: 'Alcaldesa', contacto_responsable: 'p@ls.do' } },
  { id: 'r2', document_id: 'terminos-uso', document_version: '0.2', document_sha256: h('d'), template_sha256: h('e'), record_hash: h('f'), prev_hash: h('c'),
    signer_name: 'Ana <b>Pérez</b>', signer_role: 'Alcaldesa & "jefa"', email: 'ana@ls.do', accepted_at: '2026-12-23T15:00:00.000Z', auth_method: 'password', ip: '10.0.0.9', user_agent: 'UA/1',
    rendered_data: { nombre_oficial: 'Laguna <Salada>' } }
];
const documents = [{ id: 'acuerdo-tratamiento-datos', titulo: 'Acuerdo de tratamiento de datos' }, { id: 'terminos-uso', titulo: 'Términos de uso' }];
const html = buildReceiptHtml({ records, documents });

assert.match(html, /^<!doctype html>/i);
assert.ok(!html.includes('<b>Pérez') && html.includes('Ana &lt;b&gt;Pérez&lt;/b&gt;'), 'nombre escapado');
assert.ok(html.includes('Laguna &lt;Salada&gt;'), 'ayuntamiento escapado');
assert.ok(html.includes('Alcaldesa &amp; &quot;jefa&quot;'), 'cargo escapado');
for (const t of ['Acuerdo de tratamiento de datos', 'Términos de uso', 'ana@ls.do', 'versión 0.1', 'versión 0.2']) assert.ok(html.includes(t), t);
for (const c of 'abcdef') assert.ok(html.includes(h(c)), `huella ${c}`);
assert.match(html, /23 de diciembre de 2026/, 'fecha legible en hora de República Dominicana');
assert.match(html, /2026-12-23T15:00:00\.000Z/, 'fecha exacta UTC');
assert.match(html, /@media print/);
assert.ok(!/<script/i.test(html), 'sin scripts');
assert.match(html, /Constancia de aceptación/);

// Un documento sin título conocido muestra su id; sin registros no hay constancia.
assert.ok(buildReceiptHtml({ records, documents: [] }).includes('terminos-uso'));
assert.throws(() => buildReceiptHtml({ records: [], documents }), /constancia-vacia/);
assert.throws(() => buildReceiptHtml({ records: null }), /constancia-vacia/);
console.log('legal-receipt ok');
