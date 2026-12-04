// SW-122: lógica compartida y pantallas del registro autónomo (solicitud pública, página de invitación, lista en Master Admin).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  validateSignupForm, validatePasswords, invitationLink, tokenFromSearch, signupErrorMessage,
  submitSignupRequest, checkInvitation, redeemInvitation, reviewSignupRequest, fetchSignupRequests, sortSignupRequests
} from '../shared/municipality-signup.js';
import { renderSignupForm, renderSignupSent, renderInvitePage, renderSignupRequests } from '../frontend/components/signup-screens.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const TOKEN = `swi_${'ab'.repeat(32)}`;
const cfg = (fetchImpl) => ({ url: 'https://x.supabase.co', anonKey: 'anon-key', fetchImpl });
const reply = (status, body) => async () => new Response(JSON.stringify(body), { status });

test('el formulario normaliza y valida igual que el servidor', () => {
  const ok = validateSignupForm({ municipality_name: '  Ayuntamiento  de Ejemplo ', contact_name: ' Ana ', contact_email: ' ANA@Ejemplo.gob.do ', contact_phone: '', contact_role: 'Alcaldesa' });
  assert.equal(ok.valid, true);
  assert.equal(ok.value.municipality_name, 'Ayuntamiento de Ejemplo');
  assert.equal(ok.value.contact_email, 'ana@ejemplo.gob.do');
  for (const bad of [{ municipality_name: 'ab' }, { contact_name: '' }, { contact_email: 'no-es-correo' }]) {
    const r = validateSignupForm({ municipality_name: 'Ayuntamiento', contact_name: 'Ana', contact_email: 'a@b.do', ...bad });
    assert.equal(r.valid, false); assert.ok(r.errors.length >= 1);
  }
});

test('contraseñas: mínimo 10 caracteres y deben coincidir', () => {
  assert.equal(validatePasswords('corta', 'corta').valid, false);
  assert.equal(validatePasswords('MiClaveSegura2026', 'OtraDistinta2026').valid, false);
  assert.equal(validatePasswords('MiClaveSegura2026', 'MiClaveSegura2026').valid, true);
});

test('el enlace de invitación se arma con el origen y se lee de la URL', () => {
  assert.equal(invitationLink('https://smartwaste.mtitservices.net', TOKEN), `https://smartwaste.mtitservices.net/registro?t=${TOKEN}`);
  assert.equal(tokenFromSearch(`?t=${TOKEN}`), TOKEN);
  assert.equal(tokenFromSearch('?t=hola'), '');
  assert.equal(tokenFromSearch(''), '');
});

test('la solicitud pública llama a la función con la llave anon, sin sesión, y envía el campo trampa', async () => {
  let call;
  const fetchImpl = async (url, init) => { call = { url, init }; return new Response(JSON.stringify({ ok: true }), { status: 200 }); };
  const r = await submitSignupRequest(cfg(fetchImpl), { municipality_name: 'Ayuntamiento de Ejemplo', contact_name: 'Ana', contact_email: 'ana@ejemplo.gob.do' }, { website: '' });
  assert.equal(r.ok, true);
  assert.equal(call.url, 'https://x.supabase.co/functions/v1/request-municipality-signup');
  assert.equal(call.init.headers.apikey, 'anon-key');
  assert.equal(call.init.headers.Authorization, 'Bearer anon-key');
  const sent = JSON.parse(call.init.body);
  assert.equal(sent.contact_email, 'ana@ejemplo.gob.do');
  assert.equal(sent.website, '');
  const invalid = await submitSignupRequest(cfg(fetchImpl), { municipality_name: 'ab', contact_name: '', contact_email: 'x' });
  assert.equal(invalid.ok, false);
});

test('los errores del servidor se traducen a mensajes claros', async () => {
  const limited = await submitSignupRequest(cfg(reply(429, { error: 'Demasiadas solicitudes.' })), { municipality_name: 'Ayuntamiento de Ejemplo', contact_name: 'Ana', contact_email: 'a@b.do' });
  assert.equal(limited.ok, false); assert.match(limited.message, /demasiadas|más tarde/i);
  const down = await submitSignupRequest(cfg(async () => { throw new Error('network'); }), { municipality_name: 'Ayuntamiento de Ejemplo', contact_name: 'Ana', contact_email: 'a@b.do' });
  assert.equal(down.ok, false); assert.match(down.message, /conexión/i);
  assert.match(signupErrorMessage(410, ''), /venci|usó/i);
  assert.match(signupErrorMessage(409, ''), /ya tiene una cuenta/i);
});

test('comprobar y canjear la invitación usan check y redeem; nunca se manda la confirmación de contraseña', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); return new Response(JSON.stringify({ ok: true, municipality_name: 'Ayuntamiento de Ejemplo', contact_name: 'Ana', contact_email: 'ana@ejemplo.gob.do', municipality: { id: 'm1', name: 'Ayuntamiento de Ejemplo' }, email: 'ana@ejemplo.gob.do', valid_until: '2027-01-02', trucks: 3 }), { status: 200 }); };
  const checked = await checkInvitation(cfg(fetchImpl), TOKEN);
  assert.equal(checked.ok, true); assert.equal(checked.municipalityName, 'Ayuntamiento de Ejemplo');
  assert.equal(calls[0].url, 'https://x.supabase.co/functions/v1/redeem-municipality-invite');
  assert.deepEqual(calls[0].body, { token: TOKEN, action: 'check' });
  const short = await redeemInvitation(cfg(fetchImpl), { token: TOKEN, password: 'corta', confirm: 'corta' });
  assert.equal(short.ok, false); assert.equal(calls.length, 1, 'no llama al servidor con datos inválidos');
  const done = await redeemInvitation(cfg(fetchImpl), { token: TOKEN, password: 'MiClaveSegura2026', confirm: 'MiClaveSegura2026', municipality_name: ' Ayuntamiento de Ejemplo ' });
  assert.equal(done.ok, true); assert.equal(done.email, 'ana@ejemplo.gob.do'); assert.equal(done.trucks, 3);
  assert.deepEqual(calls[1].body, { token: TOKEN, action: 'redeem', password: 'MiClaveSegura2026', municipality_name: 'Ayuntamiento de Ejemplo' });
  const gone = await checkInvitation(cfg(reply(410, { error: 'Este enlace ya se usó o venció. Pide uno nuevo.' })), TOKEN);
  assert.equal(gone.ok, false); assert.equal(gone.gone, true);
  assert.equal((await checkInvitation(cfg(fetchImpl), 'hola')).ok, false);
});

test('Master Admin: aprobar devuelve el enlace listo y rechazar manda la nota, con la sesión del propio usuario', async () => {
  const invoked = [];
  const client = { functions: { invoke: async (name, opts) => { invoked.push({ name, body: opts.body }); return { data: { ok: true, status: opts.body.action === 'approve' ? 'approved' : 'rejected', token: TOKEN, expires_at: '2026-12-10T20:00:00.000Z' }, error: null }; } } };
  const approved = await reviewSignupRequest(client, { requestId: 'req-1', action: 'approve', origin: 'https://smartwaste.mtitservices.net' });
  assert.equal(approved.ok, true);
  assert.equal(approved.link, `https://smartwaste.mtitservices.net/registro?t=${TOKEN}`);
  assert.equal(approved.expiresAt, '2026-12-10T20:00:00.000Z');
  const rejected = await reviewSignupRequest(client, { requestId: 'req-1', action: 'reject', note: ' Spam ' });
  assert.equal(rejected.ok, true); assert.equal(rejected.link, undefined);
  assert.deepEqual(invoked.map((c) => [c.name, c.body.action]), [['review-municipality-signup', 'approve'], ['review-municipality-signup', 'reject']]);
  assert.equal(invoked[1].body.note, 'Spam');
  assert.equal((await reviewSignupRequest(null, { requestId: 'r', action: 'approve' })).ok, false);
  const denied = await reviewSignupRequest({ functions: { invoke: async () => ({ data: null, error: { message: 'Caller is not authorized' } }) } }, { requestId: 'r', action: 'approve' });
  assert.equal(denied.ok, false); assert.match(denied.message, /Master Admin/);
});

test('la lista se lee de la tabla y pone las pendientes primero', async () => {
  const rows = [
    { id: 'a', status: 'completed', created_at: '2026-12-01T10:00:00Z' },
    { id: 'b', status: 'pending', created_at: '2026-12-02T10:00:00Z' },
    { id: 'c', status: 'pending', created_at: '2026-12-03T10:00:00Z' },
    { id: 'd', status: 'approved', created_at: '2026-12-03T11:00:00Z' }
  ];
  assert.deepEqual(sortSignupRequests(rows).map((r) => r.id), ['b', 'c', 'd', 'a']);
  let table;
  const client = { from: (t) => { table = t; return { select: () => ({ order: async () => ({ data: rows, error: null }) }) }; } };
  const r = await fetchSignupRequests(client);
  assert.equal(table, 'municipality_signup_requests'); assert.equal(r.ok, true); assert.equal(r.data[0].id, 'b');
  const fail = await fetchSignupRequests({ from: () => ({ select: () => ({ order: async () => ({ data: null, error: { message: 'x' } }) }) }) });
  assert.equal(fail.ok, false);
});

test('pantalla de solicitud: campos, campo trampa oculto y aviso de que no crea cuenta todavía', () => {
  const html = renderSignupForm({ values: { municipality_name: 'Ayuntamiento <b>X</b>' }, error: 'Escribe tu nombre.' });
  assert.match(html, /name="municipality_name"/); assert.match(html, /name="contact_email"/); assert.match(html, /name="contact_phone"/);
  assert.match(html, /name="website"[^>]*tabindex="-1"[^>]*autocomplete="off"/);
  assert.match(html, /data-signup-error/); assert.ok(!html.includes('<b>X</b>'), 'escapa el HTML');
  assert.match(html, /30 días/); assert.match(html, /3 camiones/);
  assert.match(renderSignupSent({ email: 'ana@ejemplo.gob.do' }), /ana@ejemplo\.gob\.do/);
});

test('pantalla de invitación: cargando, enlace vencido, formulario y éxito', () => {
  assert.match(renderInvitePage({ phase: 'loading' }), /Comprobando/);
  assert.match(renderInvitePage({ phase: 'gone', message: 'Este enlace ya se usó o venció. Pide uno nuevo.' }), /ya se usó o venció/);
  const form = renderInvitePage({ phase: 'form', municipalityName: 'Ayuntamiento de Ejemplo', contactName: 'Ana', email: 'ana@ejemplo.gob.do', error: 'Las contraseñas no coinciden.' });
  assert.match(form, /name="municipality_name"[^>]*value="Ayuntamiento de Ejemplo"/);
  assert.match(form, /name="password"[^>]*type="password"|type="password"[^>]*name="password"/);
  assert.match(form, /name="confirm"/); assert.match(form, /autocomplete="new-password"/); assert.match(form, /ana@ejemplo\.gob\.do/);
  assert.match(form, /no coinciden/);
  const done = renderInvitePage({ phase: 'done', email: 'ana@ejemplo.gob.do', municipalityName: 'Ayuntamiento de Ejemplo', validUntil: '2027-01-02', trucks: 3, appUrl: '/' });
  assert.match(done, /Entrar a SmartWaste/); assert.match(done, /3 camiones/); assert.match(done, /2027-01-02/);
});

test('lista de Master Admin: pendientes con aprobar/rechazar, enlace mostrado una vez y datos escapados', () => {
  const requests = [
    { id: 'r1', municipality_name: 'Ayuntamiento <i>Uno</i>', contact_name: 'Ana', contact_email: 'ana@ejemplo.gob.do', contact_phone: '809-555-0100', contact_role: 'Alcaldesa', status: 'pending', created_at: '2026-12-03T10:00:00Z' },
    { id: 'r2', municipality_name: 'Ayuntamiento Dos', contact_name: 'Luis', contact_email: 'luis@ejemplo.gob.do', status: 'approved', created_at: '2026-12-02T10:00:00Z' },
    { id: 'r3', municipality_name: 'Ayuntamiento Tres', contact_name: 'Eva', contact_email: 'eva@ejemplo.gob.do', status: 'completed', created_at: '2026-12-01T10:00:00Z' }
  ];
  const html = renderSignupRequests({ requests, link: { requestId: 'r2', url: `https://smartwaste.mtitservices.net/registro?t=${TOKEN}`, expiresAt: '2026-12-10T20:00:00.000Z' } });
  assert.match(html, /data-signup-approve="r1"/); assert.match(html, /data-signup-reject="r1"/);
  assert.match(html, /data-signup-approve="r2"/, 'una aprobada sin usar se puede volver a aprobar para un enlace nuevo');
  assert.ok(!/data-signup-approve="r3"/.test(html), 'una completada ya no se aprueba');
  assert.ok(html.includes(`/registro?t=${TOKEN}`)); assert.match(html, /data-signup-copy/); assert.match(html, /solo se muestra ahora/i);
  assert.ok(!html.includes('<i>Uno</i>'), 'escapa el HTML');
  assert.match(renderSignupRequests({ requests: [] }), /Sin solicitudes/);
  assert.ok(!renderSignupRequests({ requests }).includes('swi_'), 'sin enlace activo no aparece ningún token');
});

test('cableado: páginas públicas, rewrites, inyección de config y Master Admin', () => {
  for (const [page, js] of [['solicitar-acceso', 'solicitar-acceso.js'], ['registro', 'registro.js']]) {
    const html = read(`frontend/${page}.html`);
    assert.match(html, new RegExp(`<script type="module" src="\\./${js.replace('.', '\\.')}">`));
    assert.ok(!/auth-gate/.test(html)); assert.match(html, /id="signupRoot"/); assert.match(html, /<base href="\/">/);
    assert.match(html, /name="robots" content="noindex/);
  }
  const vercel = JSON.parse(read('vercel.json'));
  for (const s of ['/solicitar-acceso', '/registro']) assert.ok(vercel.rewrites.some((r) => r.source === s && r.destination === `${s}.html`), s);
  const build = read('scripts/build-frontend-config.mjs');
  assert.match(build, /solicitar-acceso\.html/); assert.match(build, /registro\.html/);
  const app = read('frontend/app.js');
  assert.match(app, /municipality-signup\.js/); assert.match(app, /signup-screens\.js/); assert.match(app, /masterSignupRequests/);
  for (const f of ['frontend/solicitar-acceso.js', 'frontend/registro.js', 'shared/municipality-signup.js', 'frontend/components/signup-screens.js']) {
    assert.ok(!/service_role|SERVICE_ROLE/.test(read(f)), `${f} no menciona service_role`);
  }
});

test('la sección de solicitudes aparece también cuando los datos demo no están ocultos', () => {
  const app = read('frontend/app.js');
  assert.equal((app.match(/<div id="masterSignupRequests">/g) ?? []).length, 2, 'una vez por cada rama de renderMaster');
});
