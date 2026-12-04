// SW-122: Master Admin aprueba (genera invitación de un solo uso, 7 días) o rechaza una solicitud de acceso.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFakeSupabase, makeEnv } from './helpers/fake-supabase.mjs';
import { createReviewSignupHandler, sha256Hex } from '../supabase/functions/review-municipality-signup/handler.js';

const NOW = new Date('2026-12-03T20:00:00.000Z');
const DAY = 24 * 3600000;

function req(body, { auth = true } = {}) {
  return new Request('http://local/functions/v1/review-municipality-signup', {
    method: 'POST', headers: auth ? { Authorization: 'Bearer caller-jwt' } : {}, body: JSON.stringify(body)
  });
}
function setup({ superadmin = true, requests, invitations = [], callerId = 'sa-1' } = {}) {
  const fake = createFakeSupabase({
    callerId,
    clock: () => NOW.toISOString(),
    tables: {
      memberships: superadmin ? [{ id: 'm1', profile_id: 'sa-1', role: 'mt_superadmin', status: 'active' }] : [],
      municipality_signup_requests: requests ?? [{ id: 'req-1', municipality_name: 'Ayuntamiento de Ejemplo', contact_name: 'Ana', contact_email: 'ana@ejemplo.gob.do', status: 'pending' }],
      municipality_invitations: invitations
    }
  });
  const handler = createReviewSignupHandler({ createClient: fake.createClient, env: makeEnv(), now: () => NOW });
  return { fake, handler };
}

test('exige sesión válida y rol mt_superadmin activo, sin escribir nada si no lo tiene', async () => {
  const a = setup();
  assert.equal((await a.handler(req({ request_id: 'req-1', action: 'approve' }, { auth: false }))).status, 401);
  const b = setup({ callerId: null });
  assert.equal((await b.handler(req({ request_id: 'req-1', action: 'approve' }))).status, 401);
  const c = setup({ superadmin: false });
  assert.equal((await c.handler(req({ request_id: 'req-1', action: 'approve' }))).status, 403);
  assert.equal(c.fake.db.municipality_invitations.length, 0);
  assert.equal(c.fake.db.municipality_signup_requests[0].status, 'pending');
});

test('valida la acción y la solicitud', async () => {
  const { handler } = setup();
  assert.equal((await handler(req({ request_id: 'req-1', action: 'borrar' }))).status, 400);
  assert.equal((await handler(req({ action: 'approve' }))).status, 400);
  assert.equal((await handler(req({ request_id: 'no-existe', action: 'approve' }))).status, 404);
});

test('aprobar genera un token de un solo uso con vencimiento a 7 días y solo guarda su hash', async () => {
  const { fake, handler } = setup();
  const res = await handler(req({ request_id: 'req-1', action: 'approve' }));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.match(body.token, /^swi_[0-9a-f]{64}$/);
  assert.equal(body.expires_at, new Date(NOW.getTime() + 7 * DAY).toISOString());
  const [inv] = fake.db.municipality_invitations;
  assert.equal(inv.request_id, 'req-1');
  assert.equal(inv.token_hash, await sha256Hex(body.token));
  assert.equal(inv.expires_at, body.expires_at);
  assert.equal(inv.created_by, 'sa-1');
  assert.ok(!JSON.stringify(fake.db).includes(body.token), 'el token nunca se guarda en claro');
  const request = fake.db.municipality_signup_requests[0];
  assert.equal(request.status, 'approved');
  assert.equal(request.reviewed_by, 'sa-1');
  assert.equal(request.reviewed_at, NOW.toISOString());
});

test('volver a aprobar invalida el enlace anterior y genera uno nuevo', async () => {
  const old = { id: 'inv-old', request_id: 'req-1', token_hash: 'hash-old', expires_at: new Date(NOW.getTime() + 3 * DAY).toISOString(), used_at: null };
  const { fake, handler } = setup({
    requests: [{ id: 'req-1', municipality_name: 'Ayuntamiento de Ejemplo', contact_name: 'Ana', contact_email: 'ana@ejemplo.gob.do', status: 'approved' }],
    invitations: [old]
  });
  const res = await handler(req({ request_id: 'req-1', action: 'approve' }));
  assert.equal(res.status, 200);
  const rows = fake.db.municipality_invitations;
  assert.equal(rows.length, 2);
  assert.equal(rows.find((r) => r.id === 'inv-old').expires_at, NOW.toISOString(), 'el enlace anterior vence ya');
  assert.notEqual(rows.find((r) => r.id !== 'inv-old').token_hash, 'hash-old');
});

test('una solicitud ya completada o rechazada no se puede aprobar', async () => {
  for (const status of ['completed', 'rejected']) {
    const { fake, handler } = setup({ requests: [{ id: 'req-1', municipality_name: 'X Ayuntamiento', contact_name: 'Ana', contact_email: 'a@b.do', status }] });
    assert.equal((await handler(req({ request_id: 'req-1', action: 'approve' }))).status, 409, status);
    assert.equal(fake.db.municipality_invitations.length, 0);
  }
});

test('rechazar guarda la nota, cierra la solicitud y vence cualquier enlace sin usar', async () => {
  const open = { id: 'inv-1', request_id: 'req-1', token_hash: 'h1', expires_at: new Date(NOW.getTime() + 2 * DAY).toISOString(), used_at: null };
  const { fake, handler } = setup({
    requests: [{ id: 'req-1', municipality_name: 'Ayuntamiento de Ejemplo', contact_name: 'Ana', contact_email: 'ana@ejemplo.gob.do', status: 'approved' }],
    invitations: [open]
  });
  const res = await handler(req({ request_id: 'req-1', action: 'reject', note: '  No es un ayuntamiento  ' }));
  assert.equal(res.status, 200);
  const request = fake.db.municipality_signup_requests[0];
  assert.equal(request.status, 'rejected');
  assert.equal(request.review_note, 'No es un ayuntamiento');
  assert.equal(fake.db.municipality_invitations[0].expires_at, NOW.toISOString());
  const done = setup({ requests: [{ id: 'req-1', municipality_name: 'X Ayuntamiento', contact_name: 'Ana', contact_email: 'a@b.do', status: 'completed' }] });
  assert.equal((await done.handler(req({ request_id: 'req-1', action: 'reject' }))).status, 409);
});
