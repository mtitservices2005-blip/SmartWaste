// H3 / pasada de correcciones tras la revisión independiente (C1, C2, I1, I3, I7, I8, I9).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { renderLegalDocument, normalizeLegalText } from '../shared/legal-render.js';
import { normalizeLegalText as scriptNormalize } from '../scripts/legal-docs.mjs';
import { canonicalRecord, chainHash, verifyChain, sha256Hex } from '../shared/legal-acceptance.js';
import { decideReauth } from '../frontend/legal-gate.js';

// C1: CRLF, BOM y espacios finales no cambian el texto generado (Windows vs Linux).
const tpl = 'Acuerdo con {{ayuntamiento.nombre_oficial}}.  \r\nSegunda línea\r\n\r\n';
const data = { nombre_oficial: 'Laguna Salada' };
assert.equal(renderLegalDocument(tpl, data).text, renderLegalDocument(tpl.replace(/\r\n/g, '\n'), data).text);
assert.equal(renderLegalDocument('\ufeffA {{ayuntamiento.nombre_oficial}}\n', data).text, renderLegalDocument('A {{ayuntamiento.nombre_oficial}}\n', data).text);
for (const sample of [tpl, '\ufeffhola  \r\nmundo\n\n\n', 'e\u0301\n']) assert.equal(normalizeLegalText(sample), scriptNormalize(sample), 'misma normalización que el manifiesto');

// C2: el paquete que viaja con la función coincide con docs/legal (si no, correr node scripts/build-legal-bundle.mjs --write).
const bundle = await import('../supabase/functions/accept-legal-documents/legal-bundle.js');
assert.deepEqual(bundle.manifest, JSON.parse(readFileSync('docs/legal/manifest.json', 'utf8')));
for (const doc of bundle.manifest.documents.filter((d) => d.id in bundle.templates)) assert.equal(bundle.templates[doc.id], normalizeLegalText(readFileSync(`docs/legal/${doc.archivo}`, 'utf8')), doc.id);
assert.match(readFileSync('supabase/functions/accept-legal-documents/index.ts', 'utf8'), /from '\.\/legal-bundle\.js'/);
assert.ok(!/readTextFile/.test(readFileSync('supabase/functions/accept-legal-documents/index.ts', 'utf8')), 'no depende de archivos sueltos');

// I8 + I7: la huella usa la fecha normalizada y cubre ip, navegador y datos del ayuntamiento.
const rec = { municipality_id: 'm', user_id: 'u', email: 'a@b.do', signer_name: 'Ana Pérez', signer_role: 'Alcaldesa', document_id: 'terminos-uso', document_version: '0.1', document_sha256: 'a'.repeat(64), template_sha256: 'b'.repeat(64), accepted_at: '2026-12-23T15:00:00.120Z', auth_method: 'password', read_to_end: true, ip: '10.0.0.9', user_agent: 'UA', rendered_data: { nombre_oficial: 'LS', domicilio: 'C1', representante_nombre: 'Ana', representante_cargo: 'Alc', contacto_responsable: 'x' } };
assert.equal(canonicalRecord({ ...rec, accepted_at: '2026-12-23T15:00:00.12+00:00' }), canonicalRecord(rec), 'formato de Postgres = formato JS');
assert.equal(canonicalRecord({ ...rec, rendered_data: { ...rec.rendered_data } }), canonicalRecord({ ...rec, rendered_data: Object.fromEntries(Object.entries(rec.rendered_data).reverse()) }), 'orden de claves irrelevante');
for (const change of [{ ip: '1.1.1.1' }, { user_agent: 'otro' }, { rendered_data: { ...rec.rendered_data, domicilio: 'otro' } }]) assert.notEqual(canonicalRecord({ ...rec, ...change }), canonicalRecord(rec), JSON.stringify(change).slice(0, 30));

// Verificador de la cadena, con las filas tal como las devuelve Postgres.
const rows = [];
let prev = null;
for (const [i, doc] of ['acuerdo-tratamiento-datos', 'terminos-uso'].entries()) {
  const r = { ...rec, id: `id${i}`, document_id: doc, prev_hash: prev };
  r.record_hash = await chainHash(prev, r); prev = r.record_hash; rows.push(r);
}
const fromPg = (r) => ({ ...r, accepted_at: '2026-12-23T15:00:00.12+00:00' });
assert.deepEqual(await verifyChain(rows.map(fromPg)), { ok: true, count: 2 });
assert.equal((await verifyChain([rows[0], { ...rows[1], ip: '6.6.6.6' }])).ok, false, 'campo alterado');
assert.equal((await verifyChain([rows[1]])).ok, false, 'falta el primer eslabón');
assert.equal((await verifyChain([rows[0], { ...rows[1], prev_hash: 'f'.repeat(64) }])).ok, false, 'eslabón previo inexistente');
assert.deepEqual(await verifyChain([]), { ok: true, count: 0 });

// I7: la base exige que el eslabón previo exista en el mismo municipio.
const sql = readFileSync(`supabase/migrations/${readdirSync('supabase/migrations').find((f) => /sw150_legal_acceptances/.test(f))}`, 'utf8');
assert.match(sql, /legal_acceptances_check_prev/); assert.match(sql, /record_hash = new\.prev_hash and (la\.)?municipality_id = new\.municipality_id|municipality_id = new\.municipality_id and (la\.)?record_hash = new\.prev_hash/);
assert.ok(!/(nadie|ni siquiera)[^\n]*service_role[^\n]*(puede|pueden)\s+(editar|borrar)\.?\s*$/m.test(sql.split('\n').slice(0, 6).join('\n')) || /propietario|dueño/i.test(sql.split('\n').slice(0, 8).join('\n')), 'el encabezado no promete lo que el dueño de la base sí puede');

// I9: el build publica solo manifiesto + documentos obligatorios, y solo con la bandera encendida.
const build = readFileSync('scripts/build-frontend-config.mjs', 'utf8');
assert.ok(!/\^\[a-z0-9-\]\+\\\.md\$/.test(build), 'no copia todos los .md');
assert.match(build, /REQUIRED_DOCUMENTS/); assert.match(build, /SMARTWASTE_LEGAL_ACCEPTANCE/);

// I1: si se escribió contraseña siempre se verifica; la sesión fresca solo sirve sin contraseña; Google no usa contraseña.
const tok = 'h.x.s';
assert.deepEqual(decideReauth({ kind: 'password', password: 'abc', freshToken: tok }), { action: 'sign-in' });
assert.deepEqual(decideReauth({ kind: 'password', password: '', freshToken: tok }), { action: 'use-session', token: tok });
assert.deepEqual(decideReauth({ kind: 'password', password: '', freshToken: null }), { action: 'need-password' });
assert.deepEqual(decideReauth({ kind: 'google', password: 'ignorada', freshToken: tok }), { action: 'use-session', token: tok });
assert.deepEqual(decideReauth({ kind: 'google', password: '', freshToken: null }), { action: 'need-google' });
console.log('legal-h3-review-fixes ok');
