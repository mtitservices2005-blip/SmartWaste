// H3 / Tarea 6: correo de constancia por Resend (misma vía que request-municipality-signup).
import assert from 'node:assert/strict';
import { buildReceiptEmail, sendViaResend } from '../shared/legal-email.js';

const h = (c) => c.repeat(64);
const records = [{ document_id: 'terminos-uso', document_version: '0.1', document_sha256: h('a'), template_sha256: h('b'), record_hash: h('c'), signer_name: 'Ana Pérez', signer_role: 'Alcaldesa', email: 'ana@ls.do', accepted_at: '2026-12-23T15:00:00.000Z', auth_method: 'password', rendered_data: { nombre_oficial: 'Laguna Salada' } }];
const documents = [{ id: 'terminos-uso', titulo: 'Términos de uso' }];

const msg = buildReceiptEmail({ records, documents, from: 'SmartWaste <legal@mtitservices.net>', to: ['ana@ls.do', 'legal@mtitservices.net', 'ANA@ls.do', ''] });
assert.equal(msg.from, 'SmartWaste <legal@mtitservices.net>');
assert.deepEqual(msg.to, ['ana@ls.do', 'legal@mtitservices.net'], 'sin repetidos ni vacíos');
assert.match(msg.subject, /Constancia de aceptación/); assert.ok(msg.subject.includes('Laguna Salada'));
assert.match(msg.html, /Términos de uso/); assert.ok(msg.html.includes(h('c')));
assert.throws(() => buildReceiptEmail({ records: [], documents, from: 'x', to: ['a@b.do'] }), /constancia-vacia/);
assert.throws(() => buildReceiptEmail({ records, documents, from: 'x', to: [] }), /sin-destinatarios/);
assert.ok(!buildReceiptEmail({ records: [{ ...records[0], rendered_data: { nombre_oficial: 'A\r\nBcc: x@y.z' } }], documents, from: 'x', to: ['a@b.do'] }).subject.match(/[\r\n]/), 'sin saltos de línea en el asunto');

// Resend: POST con clave Bearer; nunca lanza.
const calls = [];
const okFetch = async (url, init) => { calls.push({ url, init }); return { ok: true, status: 200 }; };
assert.deepEqual(await sendViaResend({ fetchImpl: okFetch, apiKey: 'rk_test', message: msg }), { ok: true, status: 200 });
assert.equal(calls[0].url, 'https://api.resend.com/emails'); assert.equal(calls[0].init.method, 'POST');
assert.equal(calls[0].init.headers.Authorization, 'Bearer rk_test');
assert.deepEqual(JSON.parse(calls[0].init.body).to, msg.to);
assert.deepEqual(await sendViaResend({ fetchImpl: async () => ({ ok: false, status: 422 }), apiKey: 'k', message: msg }), { ok: false, status: 422 });
assert.deepEqual(await sendViaResend({ fetchImpl: async () => { throw new Error('red'); }, apiKey: 'k', message: msg }), { ok: false, status: 0 });
assert.deepEqual(await sendViaResend({ fetchImpl: okFetch, apiKey: '', message: msg }), { ok: false, status: 0, skipped: true }, 'sin clave no se intenta');
console.log('legal-email ok');
