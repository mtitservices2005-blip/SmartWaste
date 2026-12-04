// SW-122: el ayuntamiento aprobado abre su enlace personal, confirma el nombre, elige su contraseña y se crean
// ayuntamiento, administrador y licencia de prueba (30 días, 3 camiones). El enlace sirve una sola vez.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFakeSupabase, makeEnv } from './helpers/fake-supabase.mjs';
import { createRedeemInviteHandler, sha256Hex, municipalitySlug, TRIAL_DAYS, TRIAL_TRUCKS } from '../supabase/functions/redeem-municipality-invite/handler.js';

const NOW = new Date('2026-12-03T20:00:00.000Z');
const DAY = 24 * 3600000;
const TOKEN = `swi_${'ab'.repeat(32)}`;
const PASSWORD = 'MiClaveSegura2026';

function req(body, method = 'POST') {
  return new Request('http://local/functions/v1/redeem-municipality-invite', { method, body: method === 'POST' ? JSON.stringify(body) : undefined });
}
async function setup({ invitation = {}, request = {}, fail = {}, existingEmails = [], noInvitation = false } = {}) {
  const inv = { id: 'inv-1', request_id: 'req-1', token_hash: await sha256Hex(TOKEN), expires_at: new Date(NOW.getTime() + 3 * DAY).toISOString(), used_at: null, ...invitation };
  const fake = createFakeSupabase({
    clock: () => NOW.toISOString(), fail, existingEmails,
    tables: {
      municipality_invitations: noInvitation ? [] : [inv],
      municipality_signup_requests: [{ id: 'req-1', municipality_name: 'Ayuntamiento de Ejemplo', contact_name: 'Ana Pérez', contact_email: 'ana@ejemplo.gob.do', status: 'approved', municipality_id: null, ...request }],
      municipalities: [], profiles: [], memberships: [], municipality_licenses: [], license_events: []
    }
  });
  const handler = createRedeemInviteHandler({ createClient: fake.createClient, env: makeEnv(), now: () => NOW });
  return { fake, handler };
}
const redeem = (extra = {}) => ({ token: TOKEN, action: 'redeem', password: PASSWORD, ...extra });

test('la prueba de los nuevos ayuntamientos es de 30 días y 3 camiones', () => {
  assert.equal(TRIAL_DAYS, 30);
  assert.equal(TRIAL_TRUCKS, 3);
  assert.match(municipalitySlug('San José de Ocoa'), /^san-jose-de-ocoa-[a-f0-9]{8}$/);
});

test('un enlace con formato inválido o desconocido responde 404 sin revelar nada', async () => {
  const { handler } = await setup();
  assert.equal((await handler(req({ token: 'hola', action: 'check' }))).status, 404);
  assert.equal((await handler(req({ token: `swi_${'cd'.repeat(32)}`, action: 'check' }))).status, 404);
  assert.equal((await handler(req({}, 'GET'))).status, 405);
  assert.equal((await handler(req({ token: TOKEN, action: 'otra' }))).status, 400);
});

test('check devuelve los datos para mostrar y no escribe nada', async () => {
  const { fake, handler } = await setup();
  const res = await handler(req({ token: TOKEN, action: 'check' }));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual({ ok: body.ok, name: body.municipality_name, contact: body.contact_name, email: body.contact_email }, { ok: true, name: 'Ayuntamiento de Ejemplo', contact: 'Ana Pérez', email: 'ana@ejemplo.gob.do' });
  assert.equal(fake.events.length, 0);
});

test('enlace vencido, usado o de una solicitud no aprobada responde 410', async () => {
  const expired = await setup({ invitation: { expires_at: new Date(NOW.getTime() - 1000).toISOString() } });
  assert.equal((await expired.handler(req({ token: TOKEN, action: 'check' }))).status, 410);
  const used = await setup({ invitation: { used_at: NOW.toISOString() } });
  assert.equal((await used.handler(req(redeem()))).status, 410);
  const rejected = await setup({ request: { status: 'rejected' } });
  assert.equal((await rejected.handler(req(redeem()))).status, 410);
  assert.equal(rejected.fake.db.municipalities.length, 0);
});

test('rechaza contraseñas cortas y nombres inválidos sin crear nada ni gastar el enlace', async () => {
  const { fake, handler } = await setup();
  assert.equal((await handler(req(redeem({ password: 'corta123' })))).status, 400);
  assert.equal((await handler(req(redeem({ password: undefined })))).status, 400);
  assert.equal((await handler(req(redeem({ municipality_name: 'ab' })))).status, 400);
  assert.equal(fake.db.municipalities.length, 0);
  assert.equal(fake.db.municipality_invitations[0].used_at, null);
});

test('canjear crea ayuntamiento, administrador con su propia contraseña y licencia de prueba', async () => {
  const { fake, handler } = await setup();
  const res = await handler(req(redeem({ municipality_name: '  Ayuntamiento de Ejemplo  ' })));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.email, 'ana@ejemplo.gob.do');
  assert.equal(body.municipality.name, 'Ayuntamiento de Ejemplo');
  assert.ok(!JSON.stringify(body).includes(PASSWORD), 'nunca se devuelve la contraseña');

  const [muni] = fake.db.municipalities;
  assert.equal(muni.status, 'onboarding');
  const user = fake.events.find((e) => Array.isArray(e) && e[0] === 'createUser')[1];
  assert.equal(user.email, 'ana@ejemplo.gob.do');
  assert.equal(user.password, PASSWORD);
  assert.equal(user.email_confirm, true);
  assert.notEqual(user.user_metadata.requires_password_change, true, 'la contraseña es la que ella eligió');
  const [membership] = fake.db.memberships;
  assert.deepEqual({ role: membership.role, status: membership.status, municipality_id: membership.municipality_id }, { role: 'municipal_admin', status: 'active', municipality_id: muni.id });
  const [license] = fake.db.municipality_licenses;
  assert.equal(license.is_trial, true);
  assert.equal(license.contracted_trucks, 3);
  assert.equal(license.valid_until, new Date(NOW.getTime() + 30 * DAY).toISOString().slice(0, 10));
  assert.equal(license.price_per_truck_year, 0);
  assert.equal(license.billing_mode, 'manual');
  const [event] = fake.db.license_events;
  assert.equal(event.type, 'alta'); assert.equal(event.trucks_delta, 3); assert.match(event.detail, /30 días/);
  assert.equal(fake.db.municipality_invitations[0].used_at, NOW.toISOString());
  const request = fake.db.municipality_signup_requests[0];
  assert.equal(request.status, 'completed'); assert.equal(request.municipality_id, muni.id);
  assert.ok(!JSON.stringify(fake.db).includes(PASSWORD), 'la contraseña no se guarda en las tablas');
});

test('si no se envía nombre se usa el de la solicitud', async () => {
  const { fake, handler } = await setup();
  assert.equal((await handler(req(redeem()))).status, 200);
  assert.equal(fake.db.municipalities[0].name, 'Ayuntamiento de Ejemplo');
});

test('el enlace sirve una sola vez', async () => {
  const { fake, handler } = await setup();
  assert.equal((await handler(req(redeem()))).status, 200);
  assert.equal((await handler(req(redeem()))).status, 410);
  assert.equal(fake.db.municipalities.length, 1);
});

test('si falla un paso se deshace todo en orden inverso y el enlace queda libre para reintentar', async () => {
  const { fake, handler } = await setup({ fail: { 'memberships:insert': 'membership failed' } });
  const res = await handler(req(redeem()));
  assert.equal(res.status, 500);
  assert.equal(fake.db.municipalities.length, 0);
  assert.equal(fake.db.profiles.length, 0);
  assert.equal(fake.db.memberships.length, 0);
  assert.ok(fake.events.some((e) => typeof e === 'string' && e.startsWith('deleteUser:')));
  assert.equal(fake.db.municipality_invitations[0].used_at, null);
  assert.equal(fake.db.municipality_signup_requests[0].status, 'approved');
});

test('si el correo ya tiene cuenta responde 409, deshace y deja el enlace libre', async () => {
  const { fake, handler } = await setup({ existingEmails: ['ana@ejemplo.gob.do'] });
  const res = await handler(req(redeem()));
  assert.equal(res.status, 409);
  assert.match((await res.json()).error, /ya tiene una cuenta/);
  assert.equal(fake.db.municipalities.length, 0);
  assert.equal(fake.db.municipality_invitations[0].used_at, null);
});

// Carreras con Master Admin (hallazgo de revisión en PR #148): rechazar o regenerar mientras alguien canjea.
function withHook(fake, table, nth, mutate) {
  let calls = 0;
  const createClient = (...args) => {
    const client = fake.createClient(...args);
    const from = client.from.bind(client);
    client.from = (t) => { if (t === table && ++calls === nth) mutate(); return from(t); };
    return client;
  };
  return createClient;
}

test('si el enlace vence justo antes de reclamarlo, no se crea nada', async () => {
  const { fake } = await setup();
  const createClient = withHook(fake, 'municipality_invitations', 2, () => { fake.db.municipality_invitations[0].expires_at = new Date(NOW.getTime() - 1000).toISOString(); });
  const handler = createRedeemInviteHandler({ createClient, env: makeEnv(), now: () => NOW });
  assert.equal((await handler(req(redeem()))).status, 410);
  assert.equal(fake.db.municipalities.length, 0);
  assert.equal(fake.db.municipality_signup_requests[0].status, 'approved');
});

test('si Master Admin rechaza mientras se crea la cuenta, se deshace todo y la solicitud sigue rechazada', async () => {
  const { fake } = await setup();
  const createClient = withHook(fake, 'municipalities', 1, () => { fake.db.municipality_signup_requests[0].status = 'rejected'; });
  const handler = createRedeemInviteHandler({ createClient, env: makeEnv(), now: () => NOW });
  assert.equal((await handler(req(redeem()))).status, 410);
  assert.equal(fake.db.municipalities.length, 0);
  assert.equal(fake.db.memberships.length, 0);
  assert.equal(fake.db.municipality_licenses.length, 0);
  assert.ok(fake.events.some((e) => typeof e === 'string' && e.startsWith('deleteUser:')));
  assert.equal(fake.db.municipality_signup_requests[0].status, 'rejected');
});
