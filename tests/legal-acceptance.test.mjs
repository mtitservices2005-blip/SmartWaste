// H3 / Tarea 1: huellas, cadena de huellas, validación del firmante y qué documentos faltan por aceptar.
import assert from 'node:assert/strict';
import { sha256Hex, canonicalRecord, chainHash, validateSigner, pendingDocuments, DECLARACION, REQUIRED_DOCUMENTS } from '../shared/legal-acceptance.js';

assert.equal(await sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
assert.equal(await sha256Hex('ñ'), await sha256Hex('ñ'));
assert.deepEqual(REQUIRED_DOCUMENTS, ['acuerdo-tratamiento-datos', 'terminos-uso']);
assert.equal(DECLARACION, 'Tengo facultad para obligar al Ayuntamiento y acepto estos documentos');

const rec = { municipality_id: 'm1', user_id: 'u1', email: 'a@b.do', signer_name: 'Ana Pérez', signer_role: 'Alcaldesa', document_id: 'terminos-uso', document_version: '0.1', document_sha256: 'aa', template_sha256: 'bb', accepted_at: '2026-12-23T12:00:00.000Z', auth_method: 'password', read_to_end: true };
assert.equal(canonicalRecord(rec), canonicalRecord({ ...rec }), 'determinista');
assert.equal(canonicalRecord({ ...rec, extra: 'x' }), canonicalRecord(rec), 'ignora campos que no son del registro');
assert.notEqual(canonicalRecord({ ...rec, signer_name: 'Ana Pérez\nOtro' }), canonicalRecord({ ...rec, signer_name: 'Ana Pérez', signer_role: 'Otro' }), 'un salto de línea no confunde campos');

const h0 = await chainHash(null, rec);
assert.match(h0, /^[0-9a-f]{64}$/);
assert.notEqual(await chainHash('x'.repeat(64), rec), h0, 'depende del eslabón anterior');
assert.notEqual(await chainHash(null, { ...rec, read_to_end: false }), h0, 'cambiar un campo cambia la huella');
assert.notEqual(await chainHash(null, { ...rec, accepted_at: '2026-12-23T12:00:00.001Z' }), h0);
assert.equal(await chainHash('', rec), h0, 'sin anterior equivale a vacío');

const good = { nombre: 'Ana Pérez', cargo: 'Alcaldesa', declaracion: DECLARACION, leidoCompleto: true };
assert.deepEqual(validateSigner(good), { ok: true, errors: [] });
const bad = (o) => validateSigner({ ...good, ...o });
assert.equal(bad({ nombre: 'Ana' }).ok, false, 'nombre completo: al menos dos palabras');
assert.equal(bad({ nombre: '   ' }).ok, false);
assert.equal(bad({ cargo: '  ' }).ok, false);
assert.equal(bad({ declaracion: 'acepto' }).ok, false);
assert.equal(bad({ leidoCompleto: false }).ok, false);
assert.equal(bad({ nombre: 'Ana <b>Pérez</b>' }).ok, false, 'sin HTML en el nombre');
assert.equal(bad({ cargo: 'x'.repeat(81) }).ok, false);
assert.equal(bad({ nombre: 'Ana ' + 'x'.repeat(130) }).ok, false);
assert.ok(bad({ nombre: '', cargo: '' }).errors.length >= 2);
assert.equal(validateSigner(null).ok, false, 'nunca lanza');

const manifest = { documents: [{ id: 'acuerdo-tratamiento-datos', version: '0.1', sha256: 'A1' }, { id: 'terminos-uso', version: '0.1', sha256: 'T1' }, { id: 'aviso-conductor', version: '0.1', sha256: 'C1' }] };
const acc = (document_id, template_sha256) => ({ document_id, template_sha256 });
assert.deepEqual(pendingDocuments({ manifest, accepted: [] }), ['acuerdo-tratamiento-datos', 'terminos-uso']);
assert.deepEqual(pendingDocuments({ manifest, accepted: [acc('acuerdo-tratamiento-datos', 'A1'), acc('terminos-uso', 'T1')] }), []);
assert.deepEqual(pendingDocuments({ manifest, accepted: [acc('acuerdo-tratamiento-datos', 'A1'), acc('terminos-uso', 'VIEJA')] }), ['terminos-uso'], 'huella distinta = versión nueva');
assert.deepEqual(pendingDocuments({ manifest, accepted: [acc('aviso-conductor', 'C1')] }), ['acuerdo-tratamiento-datos', 'terminos-uso'], 'solo cuentan los obligatorios');
assert.deepEqual(pendingDocuments({ manifest: { documents: [] }, accepted: [] }), ['acuerdo-tratamiento-datos', 'terminos-uso'], 'obligatorio ausente del manifiesto sigue pendiente');
assert.deepEqual(pendingDocuments({ manifest: null, accepted: null }), ['acuerdo-tratamiento-datos', 'terminos-uso'], 'nunca lanza');
console.log('legal-acceptance ok');
