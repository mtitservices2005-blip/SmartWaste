// H3 / Tarea 3: la Edge Function que escribe las aceptaciones. Todo con clientes falsos (sin red ni base real).
import assert from 'node:assert/strict';
import { createAcceptLegalHandler } from '../supabase/functions/accept-legal-documents/handler.js';
import { sha256Hex, chainHash, DECLARACION } from '../shared/legal-acceptance.js';
import { renderLegalDocument } from '../shared/legal-render.js';
import { legalDataFromProfile } from '../shared/municipality-profile.js';

const NOW = new Date('2026-12-23T15:00:00.000Z');
const nowSec = Math.floor(NOW.getTime() / 1000);
const templates = { 'acuerdo-tratamiento-datos': 'Acuerdo con {{ayuntamiento.nombre_oficial}}.', 'terminos-uso': 'Términos de uso. Contacto: {{ayuntamiento.contacto_responsable}}.' };
const manifest = { documents: [] };
for (const [id, t] of Object.entries(templates)) manifest.documents.push({ id, version: '0.1', estado: 'vigente', pendientes: 0, sha256: await sha256Hex(t) });
const profile = { officialName: 'Laguna Salada', address: 'Calle 1', legalRepName: 'Ana Pérez', legalRepRole: 'Alcaldesa', legalContact: 'p@ls.do' };
const env = { get: (k) => ({ SUPABASE_URL: 'http://s.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service' })[k] };

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (payload) => `h.${b64(payload)}.s`;
const reauth = (o = {}) => jwt({ sub: 'u1', iat: nowSec - 10, amr: [{ method: 'password', timestamp: nowSec - 10 }], ...o });

function world({ role = 'municipal_admin', settings = { profile }, conflicts = 0, prior = [], users = {} } = {}) {
  const inserted = [];
  let pendingConflicts = conflicts;
  const rows = [...prior];
  const userFor = (auth) => {
    const token = (auth ?? '').replace('Bearer ', '');
    if (token in users) return users[token];
    if (token === 'caller-jwt') return { id: 'u1', email: 'admin@ls.do' };
    if (token.startsWith('h.')) { try { const p = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()); return { id: p.sub, email: 'admin@ls.do' }; } catch { return null; } }
    return null;
  };
  const createClient = (url, key, opts) => {
    const auth = opts?.global?.headers?.Authorization;
    if (key === 'anon') return { auth: { async getUser() { const user = userFor(auth); return user ? { data: { user }, error: null } : { data: { user: null }, error: { message: 'bad jwt' } }; } } };
    return { from(table) {
      const q = { table, filters: {} };
      const api = {
        select() { return api; }, eq(c, v) { q.filters[c] = v; return api; }, order() { return api; }, limit() { return api; },
        async maybeSingle() {
          if (table === 'memberships') return role ? { data: { municipality_id: 'm1', role }, error: null } : { data: null, error: null };
          if (table === 'municipality_settings') return { data: settings ? { settings } : null, error: null };
          if (table === 'legal_acceptances') { const last = rows.filter((r) => r.municipality_id === q.filters.municipality_id).at(-1); return { data: last ? { record_hash: last.record_hash } : null, error: null }; }
          return { data: null, error: null };
        },
        insert(row) { q.row = row; return api; },
        async single() {
          if (pendingConflicts > 0) { pendingConflicts--; return { data: null, error: { code: '23505', message: 'duplicate key' } }; }
          rows.push(q.row); inserted.push(q.row); return { data: { id: `id${inserted.length}` }, error: null };
        }
      };
      return api;
    } };
  };
  return { createClient, inserted, rows };
}

async function documentos() {
  const out = [];
  for (const id of Object.keys(templates)) {
    const { text } = renderLegalDocument(templates[id], legalDataFromProfile(profile));
    out.push({ id, template_sha256: manifest.documents.find((d) => d.id === id).sha256, rendered_sha256: await sha256Hex(text) });
  }
  return out;
}
const good = async (o = {}) => ({ nombre: 'Ana Pérez', cargo: 'Alcaldesa', declaracion: DECLARACION, leido_completo: true, documentos: await documentos(), reauth_token: reauth(), ...o });
const req = (body, { auth = 'Bearer caller-jwt', headers = {} } = {}) => new Request('http://local/accept', { method: 'POST', headers: { ...(auth ? { Authorization: auth } : {}), 'x-forwarded-for': '10.0.0.9, 1.1.1.1', 'user-agent': 'TestBrowser/1', ...headers }, body: JSON.stringify(body) });
const run = (w, r, extra = {}) => createAcceptLegalHandler({ createClient: w.createClient, env: extra.env ?? env, manifest, templates, now: () => NOW, fetchImpl: extra.fetchImpl })(r);
const status = async (res) => [res.status, await res.json()];

// Sin sesión, método incorrecto, rol incorrecto
let w = world();
assert.equal((await run(w, new Request('http://local/accept', { method: 'GET' }))).status, 405);
assert.equal((await run(w, req(await good(), { auth: null }))).status, 401);
assert.equal((await run(w, req(await good(), { auth: 'Bearer basura' }))).status, 401);
for (const role of ['driver', 'supervisor', 'dispatcher', null]) { w = world({ role }); assert.equal((await run(w, req(await good()))).status, 403, `rol ${role}`); assert.equal(w.inserted.length, 0); }

// Validación del firmante y de la declaración
w = world();
for (const bad of [{ nombre: 'Ana' }, { cargo: '' }, { declaracion: 'ok' }, { leido_completo: false }, { nombre: 'Ana <script>' }]) { const [s] = await status(await run(w, req(await good(bad)))); assert.equal(s, 400, JSON.stringify(bad)); }
assert.equal(w.inserted.length, 0);

// Reautenticación: token de otro usuario, vencido, sin amr o de método no permitido
for (const bad of [reauth({ sub: 'otro' }), reauth({ iat: nowSec - 3600, amr: [{ method: 'password', timestamp: nowSec - 3600 }] }), reauth({ amr: [] }), reauth({ amr: [{ method: 'otp', timestamp: nowSec - 5 }] }), 'no-es-jwt', '']) {
  w = world(); const [s] = await status(await run(w, req(await good({ reauth_token: bad })))); assert.equal(s, 401, String(bad).slice(0, 30)); assert.equal(w.inserted.length, 0);
}

// Texto que cambió: huella de plantilla vieja o texto generado distinto
w = world();
let docs = await documentos(); docs[0].template_sha256 = 'f'.repeat(64);
assert.equal((await run(w, req(await good({ documentos: docs })))).status, 409);
docs = await documentos(); docs[1].rendered_sha256 = 'e'.repeat(64);
assert.equal((await run(w, req(await good({ documentos: docs })))).status, 409);
docs = (await documentos()).slice(0, 1);
assert.equal((await run(w, req(await good({ documentos: docs })))).status, 400, 'faltan documentos obligatorios');
assert.equal(w.inserted.length, 0);

// Datos del ayuntamiento incompletos
w = world({ settings: { profile: { officialName: 'Laguna Salada' } } });
const [sInc, bInc] = await status(await run(w, req(await good())));
assert.equal(sInc, 409); assert.equal(bInc.error, 'datos_ayuntamiento_incompletos'); assert.ok(bInc.faltan.includes('representante_nombre'));

// Éxito: un eslabón por documento, fecha del servidor, cadena, IP y navegador
w = world();
const [sOk, bOk] = await status(await run(w, req(await good({ accepted_at: '2000-01-01T00:00:00Z', record_hash: 'x', prev_hash: 'y' }))));
assert.equal(sOk, 201); assert.ok(bOk.constancia_id);
assert.equal(w.inserted.length, 2);
const [r1, r2] = w.inserted;
assert.equal(r1.accepted_at, NOW.toISOString(), 'fecha del servidor, no la del cuerpo');
assert.equal(r1.municipality_id, 'm1'); assert.equal(r1.user_id, 'u1'); assert.equal(r1.email, 'admin@ls.do');
assert.equal(r1.signer_name, 'Ana Pérez'); assert.equal(r1.auth_method, 'password'); assert.equal(r1.read_to_end, true);
assert.equal(r1.ip, '10.0.0.9'); assert.equal(r1.user_agent, 'TestBrowser/1');
assert.equal(r1.prev_hash, null); assert.equal(r2.prev_hash, r1.record_hash, 'encadenado');
assert.equal(r1.record_hash, await chainHash(null, r1));
assert.equal(r2.record_hash, await chainHash(r1.record_hash, r2));
assert.deepEqual(r1.rendered_data, legalDataFromProfile(profile));
assert.equal(r1.document_id, 'acuerdo-tratamiento-datos'); assert.equal(r2.document_id, 'terminos-uso');

// Continúa la cadena de lo ya guardado
w = world({ prior: [{ municipality_id: 'm1', record_hash: 'a'.repeat(64) }] });
await run(w, req(await good())); assert.equal(w.inserted[0].prev_hash, 'a'.repeat(64));

// Google cuenta como método permitido
w = world(); await run(w, req(await good({ reauth_token: reauth({ amr: [{ method: 'oauth', timestamp: nowSec - 3 }] }) })));
assert.equal(w.inserted[0].auth_method, 'google');

// Dos aceptaciones simultáneas: el índice único rechaza el sucesor repetido y la función reintenta con el eslabón nuevo
w = world({ conflicts: 2 });
assert.equal((await run(w, req(await good()))).status, 201); assert.equal(w.inserted.length, 2);
w = world({ conflicts: 50 });
assert.equal((await run(w, req(await good()))).status, 503, 'si no logra insertar, error claro y sin cadena rota');

// Nombre con HTML: se rechaza; la IP y el agente no rompen con encabezados ausentes
w = world(); assert.equal((await run(w, new Request('http://local/accept', { method: 'POST', headers: { Authorization: 'Bearer caller-jwt' }, body: JSON.stringify(await good()) }))).status, 201);
assert.equal(w.inserted[0].ip, null);

// Correo de constancia (Resend): mejor esfuerzo, nunca deshace la aceptación.
const mailEnv = { get: (k) => ({ SUPABASE_URL: 'http://s.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service', RESEND_API_KEY: 'rk', LEGAL_FROM_EMAIL: 'SmartWaste <legal@mtitservices.net>', LEGAL_NOTIFY_EMAIL: 'legal@mtitservices.net' })[k] };
let sent = [];
const goodMail = async (url, init) => { sent.push({ url, body: JSON.parse(init.body) }); return { ok: true, status: 200 }; };
w = world(); let [sMail, bMail] = await status(await run(w, req(await good()), { env: mailEnv, fetchImpl: goodMail }));
assert.equal(sMail, 201); assert.equal(bMail.correo_enviado, true); assert.equal(sent.length, 1);
assert.deepEqual(sent[0].body.to, ['admin@ls.do', 'legal@mtitservices.net']); assert.equal(sent[0].body.from, 'SmartWaste <legal@mtitservices.net>');
assert.ok(sent[0].body.html.includes(w.inserted[1].record_hash), 'la constancia lleva las huellas de ambos documentos');
w = world(); [sMail, bMail] = await status(await run(w, req(await good()), { env: mailEnv, fetchImpl: async () => ({ ok: false, status: 422 }) }));
assert.equal(sMail, 201, 'si el correo falla, la aceptación queda'); assert.equal(bMail.correo_enviado, false); assert.equal(w.inserted.length, 2);
w = world(); [sMail, bMail] = await status(await run(w, req(await good()), { env: mailEnv, fetchImpl: async () => { throw new Error('red'); } }));
assert.equal(sMail, 201); assert.equal(bMail.correo_enviado, false);
sent = []; w = world(); [sMail, bMail] = await status(await run(w, req(await good()), { fetchImpl: goodMail }));
assert.equal(sMail, 201); assert.equal(bMail.correo_enviado, false, 'sin RESEND_API_KEY no se intenta'); assert.equal(sent.length, 0);

// I6: un borrador (o con [[POR DEFINIR]] pendientes) nunca se puede aceptar, aunque la bandera del frontend esté apagada.
for (const patch of [{ estado: 'borrador' }, { pendientes: 2 }]) {
  const saved = manifest.documents.map((d) => ({ ...d }));
  Object.assign(manifest.documents[0], patch);
  w = world(); const [sB, bB] = await status(await run(w, req(await good())));
  assert.equal(sB, 409, JSON.stringify(patch)); assert.equal(bB.error, 'documento_no_vigente'); assert.equal(w.inserted.length, 0);
  manifest.documents.splice(0, manifest.documents.length, ...saved);
}
console.log('accept-legal-documents ok');
