// H3 / Tarea 4: lógica pura del portón de aceptación (sin DOM). La pantalla real se verifica en navegador.
import assert from 'node:assert/strict';
import { shouldRequireLegal, freshAuthToken, reauthKind, prepareDocuments, buildAcceptBody, acceptErrorMessage, needsLegalAcceptance } from '../frontend/legal-gate.js';
import { sha256Hex, DECLARACION } from '../shared/legal-acceptance.js';
import { legalDataFromProfile } from '../shared/municipality-profile.js';

// Activación: apagado por defecto, solo municipal_admin, nunca en el APK del conductor.
const on = { SMARTWASTE_LEGAL_ACCEPTANCE: true };
assert.equal(shouldRequireLegal({ role: 'municipal_admin', win: on }), true);
assert.equal(shouldRequireLegal({ role: 'municipal_admin', win: {} }), false, 'apagado por defecto');
assert.equal(shouldRequireLegal({ role: 'municipal_admin', win: { SMARTWASTE_LEGAL_ACCEPTANCE: 'true' } }), false, 'solo === true');
for (const role of ['driver', 'supervisor', 'dispatcher', 'mt_superadmin', null]) assert.equal(shouldRequireLegal({ role, win: on }), false, String(role));
assert.equal(shouldRequireLegal({ role: 'municipal_admin', win: { ...on, SMARTWASTE_DRIVER_APP: true } }), false);

// Sesión recién autenticada: se reutiliza su token; si es vieja, no.
const now = 1_800_000_000;
const tok = (amr) => `h.${Buffer.from(JSON.stringify({ amr })).toString('base64url')}.s`;
assert.equal(freshAuthToken({ access_token: tok([{ method: 'password', timestamp: now - 30 }]) }, now), tok([{ method: 'password', timestamp: now - 30 }]));
assert.equal(freshAuthToken({ access_token: tok([{ method: 'password', timestamp: now - 3600 }]) }, now), null);
assert.equal(freshAuthToken({ access_token: tok([{ method: 'otp', timestamp: now - 5 }]) }, now), null);
assert.equal(freshAuthToken({ access_token: 'basura' }, now), null); assert.equal(freshAuthToken(null, now), null);

assert.equal(reauthKind({ app_metadata: { provider: 'google' } }), 'google');
assert.equal(reauthKind({ app_metadata: { provider: 'email' } }), 'password'); assert.equal(reauthKind(null), 'password');

// Documentos a mostrar: texto ya con los datos del ayuntamiento, y las dos huellas.
const templates = { 'acuerdo-tratamiento-datos': 'Con {{ayuntamiento.nombre_oficial}}', 'terminos-uso': 'Contacto {{ayuntamiento.contacto_responsable}}' };
const manifest = { documents: [{ id: 'acuerdo-tratamiento-datos', titulo: 'Acuerdo', version: '0.1', sha256: await sha256Hex(templates['acuerdo-tratamiento-datos']) }, { id: 'terminos-uso', titulo: 'Términos', version: '0.1', sha256: await sha256Hex(templates['terminos-uso']) }, { id: 'aviso-conductor', titulo: 'Aviso', version: '0.1', sha256: 'a'.repeat(64) }] };
const data = legalDataFromProfile({ officialName: 'Laguna Salada', address: 'Calle 1', legalRepName: 'Ana Pérez', legalRepRole: 'Alcaldesa', legalContact: 'p@ls.do' });
const prepared = await prepareDocuments({ manifest, templates, data, ids: ['acuerdo-tratamiento-datos', 'terminos-uso'] });
assert.equal(prepared.length, 2); assert.equal(prepared[0].text, 'Con Laguna Salada\n'); assert.equal(prepared[0].titulo, 'Acuerdo');
assert.equal(prepared[0].template_sha256, manifest.documents[0].sha256); assert.equal(prepared[0].rendered_sha256, await sha256Hex('Con Laguna Salada\n'));
assert.equal(prepared[1].text, 'Contacto p@ls.do\n');

// Cuerpo enviado a la función.
const body = buildAcceptBody({ signer: { nombre: ' Ana  Pérez ', cargo: 'Alcaldesa' }, declaracion: true, leidoCompleto: true, documents: prepared, reauthToken: 'h.x.s' });
assert.equal(body.nombre, 'Ana Pérez'); assert.equal(body.declaracion, DECLARACION); assert.equal(body.leido_completo, true); assert.equal(body.reauth_token, 'h.x.s');
assert.deepEqual(body.documentos, prepared.map((d) => ({ id: d.id, template_sha256: d.template_sha256, rendered_sha256: d.rendered_sha256 })));
assert.equal(buildAcceptBody({ signer: { nombre: 'Ana Pérez', cargo: 'A' }, declaracion: false, leidoCompleto: true, documents: prepared, reauthToken: 'x' }).declaracion, '', 'sin marcar la casilla no hay declaración');

// Mensajes de error comprensibles, sin filtrar texto del servidor.
assert.match(acceptErrorMessage(401, {}), /identidad|contraseña/i);
assert.match(acceptErrorMessage(403, {}), /administrador/i);
assert.match(acceptErrorMessage(409, { error: 'documento_cambio' }), /cambi/i);
assert.match(acceptErrorMessage(409, { error: 'documento_no_vigente' }), /vigentes/i);
assert.match(acceptErrorMessage(409, { error: 'datos_ayuntamiento_incompletos' }), /datos/i);
assert.match(acceptErrorMessage(503, {}), /intenta de nuevo/i);
assert.ok(!acceptErrorMessage(500, { error: 'SELECT * FROM secreto' }).includes('SELECT'));

// ¿Falta aceptar? Solo cuenta lo aceptado con la versión actual.
assert.deepEqual(needsLegalAcceptance({ manifest, accepted: [] }), ['acuerdo-tratamiento-datos', 'terminos-uso']);
assert.deepEqual(needsLegalAcceptance({ manifest, accepted: [{ document_id: 'terminos-uso', template_sha256: manifest.documents[1].sha256 }] }), ['acuerdo-tratamiento-datos']);
assert.deepEqual(needsLegalAcceptance({ manifest, accepted: [{ document_id: 'terminos-uso', template_sha256: 'vieja' }] }), ['acuerdo-tratamiento-datos', 'terminos-uso'], 'una versión nueva exige aceptar de nuevo');
console.log('legal-acceptance-gate ok');

// Cableado: el portón corre antes de dar acceso en las tres rutas en línea, y nunca en la ruta sin conexión del conductor.
import { readFileSync } from 'node:fs';
const gate = readFileSync(new URL('../frontend/auth-gate.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
assert.equal((gate.match(/await admitLegal\(/g) ?? []).length, 3, 'tres rutas en línea');
for (const m of gate.matchAll(/await admitLegal\((\w+)\);\n\s*grantApplicationAccess\(/g)) assert.ok(m[1]);
assert.ok(!/tryOfflineAccess[\s\S]{0,400}admitLegal/.test(gate.split('async function admitLegal')[0]), 'sin portón en acceso sin conexión del conductor');
assert.match(gate, /shouldRequireLegal\(\{ role: resolved\.ctx\.role \}\)/);
console.log('legal-acceptance-gate wiring ok');
const build = readFileSync(new URL('../scripts/build-frontend-config.mjs', import.meta.url), 'utf8');
assert.match(build, /join\(DIST_DIR, 'legal'\)/, 'el build publica /legal');
console.log('legal-acceptance-gate build ok');
