// SW-122: función pública que recibe la solicitud de acceso de un ayuntamiento. No crea cuentas; solo guarda la solicitud.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFakeSupabase, makeEnv } from './helpers/fake-supabase.mjs';
import {
  createRequestSignupHandler, validateSignupPayload, sha256Hex
} from '../supabase/functions/request-municipality-signup/handler.js';

const NOW = new Date('2026-12-03T20:00:00.000Z');
const iso = (msAgo) => new Date(NOW.getTime() - msAgo).toISOString();
const HOUR = 3600000; const DAY = 24 * HOUR;
const good = { municipality_name: 'Ayuntamiento de Ejemplo', contact_name: 'Ana Pérez', contact_email: 'Ana@Ejemplo.gob.do', contact_phone: '809-555-0100', contact_role: 'Directora de servicios', website: '' };

function req(body, { method = 'POST', ip = '203.0.113.7', raw = null } = {}) {
  return new Request('http://local/functions/v1/request-municipality-signup', {
    method, headers: { 'x-forwarded-for': `${ip}, 10.0.0.1`, 'content-type': 'application/json' },
    body: method === 'POST' ? (raw ?? JSON.stringify(body)) : undefined
  });
}
const setup = (opts = {}, envExtra = {}, fetchImpl = async () => ({ ok: true })) => {
  const fake = createFakeSupabase({ tables: { municipality_signup_requests: [] , ...(opts.tables ?? {}) }, clock: () => NOW.toISOString() });
  const calls = [];
  const fetchSpy = async (...args) => { calls.push(args); return fetchImpl(...args); };
  const handler = createRequestSignupHandler({ createClient: fake.createClient, env: makeEnv(envExtra), now: () => NOW, fetchImpl: fetchSpy });
  return { fake, handler, calls };
};

test('validateSignupPayload normaliza y rechaza datos inválidos', () => {
  const ok = validateSignupPayload(good);
  assert.equal(ok.ok, true);
  assert.equal(ok.value.contact_email, 'ana@ejemplo.gob.do');
  assert.equal(ok.value.municipality_name, 'Ayuntamiento de Ejemplo');
  assert.equal(validateSignupPayload({ ...good, municipality_name: 'ab' }).ok, false);
  assert.equal(validateSignupPayload({ ...good, contact_name: '' }).ok, false);
  assert.equal(validateSignupPayload({ ...good, contact_email: 'no-es-correo' }).ok, false);
  assert.equal(validateSignupPayload({ ...good, contact_phone: 'x'.repeat(41) }).ok, false);
  assert.equal(validateSignupPayload(null).ok, false);
  assert.equal(validateSignupPayload([]).ok, false);
});

test('responde a OPTIONS y rechaza métodos distintos de POST', async () => {
  const { handler } = setup();
  assert.equal((await handler(req({}, { method: 'OPTIONS' }))).status, 204);
  assert.equal((await handler(req({}, { method: 'GET' }))).status, 405);
});

test('guarda una solicitud pendiente con correo en minúsculas y solo el hash de la IP', async () => {
  const { fake, handler } = setup();
  const res = await handler(req(good));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  const [row] = fake.db.municipality_signup_requests;
  assert.equal(row.status, 'pending');
  assert.equal(row.contact_email, 'ana@ejemplo.gob.do');
  assert.equal(row.ip_hash, await sha256Hex(':203.0.113.7'));
  assert.ok(!JSON.stringify(row).includes('203.0.113.7'), 'la IP nunca se guarda en claro');
  assert.equal(fake.events.some((e) => Array.isArray(e) && /^insert:(profiles|memberships|municipalities)/.test(e[0])), false, 'no crea cuentas ni ayuntamientos');
});

test('el campo trampa lleno responde bien pero no guarda nada', async () => {
  const { fake, handler, calls } = setup({}, { RESEND_API_KEY: 're_test', SIGNUP_NOTIFY_EMAIL: 'miguel@example.com' });
  const res = await handler(req({ ...good, website: 'http://spam.example' }));
  assert.equal(res.status, 200);
  assert.equal(fake.db.municipality_signup_requests.length, 0);
  assert.equal(calls.length, 0);
});

test('límite por IP: 5 solicitudes en una hora y la sexta se rechaza con 429', async () => {
  const hash = await sha256Hex(':203.0.113.7');
  const recent = Array.from({ length: 5 }, (_, i) => ({ id: `r${i}`, ip_hash: hash, contact_email: `otro${i}@x.do`, status: 'pending', created_at: iso(10 * 60000) }));
  const { fake, handler } = setup({ tables: { municipality_signup_requests: recent } });
  const res = await handler(req(good));
  assert.equal(res.status, 429);
  assert.equal(fake.db.municipality_signup_requests.length, 5);

  const old = recent.map((r) => ({ ...r, created_at: iso(2 * HOUR) }));
  const again = setup({ tables: { municipality_signup_requests: old } });
  assert.equal((await again.handler(req(good))).status, 200, 'las de hace más de una hora no cuentan');
});

test('límite por correo: 3 solicitudes en 24 horas y la cuarta se rechaza', async () => {
  const rows = Array.from({ length: 3 }, (_, i) => ({ id: `e${i}`, ip_hash: `h${i}`, contact_email: 'ana@ejemplo.gob.do', status: 'rejected', created_at: iso(3 * HOUR) }));
  const { fake, handler } = setup({ tables: { municipality_signup_requests: rows } });
  assert.equal((await handler(req(good))).status, 429);
  assert.equal(fake.db.municipality_signup_requests.length, 3);
});

test('tope global: 100 solicitudes en 24 horas frena nuevas solicitudes', async () => {
  const rows = Array.from({ length: 100 }, (_, i) => ({ id: `g${i}`, ip_hash: `h${i}`, contact_email: `u${i}@x.do`, status: 'pending', created_at: iso(HOUR) }));
  const { handler } = setup({ tables: { municipality_signup_requests: rows } });
  assert.equal((await handler(req(good, { ip: '198.51.100.9' }))).status, 429);
});

test('una solicitud pendiente del mismo correo no se duplica y responde igual', async () => {
  const rows = [{ id: 'p1', ip_hash: 'otro', contact_email: 'ana@ejemplo.gob.do', status: 'pending', created_at: iso(30 * 60000) }];
  const { fake, handler, calls } = setup({ tables: { municipality_signup_requests: rows } }, { RESEND_API_KEY: 're_test', SIGNUP_NOTIFY_EMAIL: 'miguel@example.com' });
  const res = await handler(req(good));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  assert.equal(fake.db.municipality_signup_requests.length, 1);
  assert.equal(calls.length, 0, 'no vuelve a avisar por correo');
});

test('rechaza cuerpos inválidos, demasiado grandes o sin configuración', async () => {
  const { handler } = setup();
  assert.equal((await handler(req(null, { raw: '{no es json' }))).status, 400);
  assert.equal((await handler(req({ ...good, contact_email: 'mal' }))).status, 400);
  assert.equal((await handler(req(null, { raw: JSON.stringify({ ...good, contact_role: 'x'.repeat(6000) }) }))).status, 413);
  const fake = createFakeSupabase({ tables: { municipality_signup_requests: [] } });
  const broken = createRequestSignupHandler({ createClient: fake.createClient, env: { get: () => undefined }, now: () => NOW });
  assert.equal((await broken(req(good))).status, 500);
});

test('avisa por correo con Resend a quien administra la plataforma', async () => {
  const { handler, calls } = setup({}, { RESEND_API_KEY: 're_test', SIGNUP_NOTIFY_EMAIL: 'miguel@example.com', SIGNUP_FROM_EMAIL: 'SmartWaste <avisos@mtitservices.net>' });
  assert.equal((await handler(req(good))).status, 200);
  assert.equal(calls.length, 1);
  const [url, init] = calls[0];
  assert.equal(url, 'https://api.resend.com/emails');
  assert.equal(init.headers.Authorization, 'Bearer re_test');
  const body = JSON.parse(init.body);
  assert.deepEqual(body.to, ['miguel@example.com']);
  assert.equal(body.from, 'SmartWaste <avisos@mtitservices.net>');
  assert.match(body.subject, /Ayuntamiento de Ejemplo/);
  assert.match(body.text, /Ana Pérez/);
  assert.doesNotMatch(body.text, /203\.0\.113\.7/, 'el aviso no incluye la IP');
});

test('si el aviso por correo falla, la solicitud igual queda guardada', async () => {
  const { fake, handler } = setup({}, { RESEND_API_KEY: 're_test', SIGNUP_NOTIFY_EMAIL: 'miguel@example.com' }, async () => { throw new Error('sin red'); });
  const res = await handler(req(good));
  assert.equal(res.status, 200);
  assert.equal(fake.db.municipality_signup_requests.length, 1);
  const noKeys = setup();
  assert.equal((await noKeys.handler(req(good))).status, 200);
  assert.equal(noKeys.calls.length, 0, 'sin clave de Resend no se intenta enviar nada');
});
