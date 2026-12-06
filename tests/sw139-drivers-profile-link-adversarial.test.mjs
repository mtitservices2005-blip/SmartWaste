// SW-139 (auditoría A1): prueba adversarial contra Postgres real (local Supabase). Un despachador/admin NO puede
// enlazar drivers.profile_id a otro usuario (p. ej. un admin de otro ayuntamiento o el superadmin); el backend
// (service_role) solo puede enlazar a un chofer activo del mismo ayuntamiento. Requiere `npx supabase start`.
import assert from 'node:assert/strict';
import { loadLocalSupabaseEnv, createServiceClient, createSignedInClient } from './integration/local-supabase-env.mjs';
import { seedScenario } from './integration/seed.mjs';

const env = loadLocalSupabaseEnv();
const service = createServiceClient(env);
const s = await seedScenario(service);
const dispatcherA = await createSignedInClient(env, s.dispatcherA.email, s.dispatcherA.password);
const adminA = await createSignedInClient(env, s.adminA.email, s.adminA.password);

const driverProfile = async () => (await service.from('drivers').select('profile_id').eq('id', s.driverRowA.id).single()).data.profile_id;
const originalProfile = await driverProfile();
assert.equal(originalProfile, s.driverUserA.id);

// Un chofer extra SIN cuenta, de este ayuntamiento, para probar altas y enlaces.
const spare = await service.from('drivers').insert({ municipality_id: s.municipalityA.id, display_name: 'Spare SW-139' }).select('*').single();
assert.equal(spare.error, null, `no se pudo crear el chofer de prueba: ${spare.error?.message}`);

// 1. El despachador intenta tomar al superadmin y al admin de OTRO ayuntamiento: debe fallar y no cambiar nada.
for (const [label, victim] of [['superadmin', s.superadmin], ['admin de otro ayuntamiento', s.adminB], ['admin del propio ayuntamiento', s.adminA]]) {
  const { error } = await dispatcherA.from('drivers').update({ profile_id: victim.id }).eq('id', spare.data.id).select('*');
  assert.ok(error, `el despachador no debe poder enlazar el chofer al ${label}`);
  assert.equal(error.code, '42501', `código esperado 42501 (${label}), recibido ${error.code}: ${error.message}`);
  const row = await service.from('drivers').select('profile_id').eq('id', spare.data.id).single();
  assert.equal(row.data.profile_id, null, `profile_id no debe cambiar (${label})`);
}

// 2. Ni el admin municipal puede cambiar ni desenlazar el profile_id de un chofer con cuenta.
{
  const swap = await adminA.from('drivers').update({ profile_id: s.superadmin.id }).eq('id', s.driverRowA.id).select('*');
  assert.ok(swap.error, 'el admin no debe poder reasignar profile_id');
  const unlink = await adminA.from('drivers').update({ profile_id: null }).eq('id', s.driverRowA.id).select('*');
  assert.ok(unlink.error, 'el admin no debe poder desenlazar profile_id');
  assert.equal(await driverProfile(), originalProfile, 'profile_id intacto');
}

// 3. Insertar un chofer ya enlazado a otro usuario desde una sesión de personal también se bloquea.
{
  const { error } = await dispatcherA.from('drivers').insert({ municipality_id: s.municipalityA.id, display_name: 'Forjado', profile_id: s.superadmin.id });
  assert.ok(error, 'el despachador no debe poder crear un chofer enlazado a otro usuario');
}

// 4. El personal SÍ puede seguir editando los demás campos del chofer (no se rompe la operación normal).
{
  const { data, error } = await dispatcherA.from('drivers').update({ phone: '8095550139' }).eq('id', s.driverRowA.id).select('phone').single();
  assert.equal(error, null, `editar el teléfono debe seguir funcionando: ${error?.message}`);
  assert.equal(data.phone, '8095550139');
}

// 5. El backend (service_role) no puede enlazar a alguien que no sea chofer activo de ese ayuntamiento...
{
  const bad = await service.from('drivers').update({ profile_id: s.superadmin.id }).eq('id', spare.data.id);
  assert.ok(bad.error, 'service_role no debe enlazar a un usuario que no es chofer de este ayuntamiento');
  assert.equal(bad.error.code, '23514');
}

// 6. ...y sí a un chofer activo del mismo ayuntamiento (el flujo de create-driver-account).
{
  const created = await service.auth.admin.createUser({ email: `spare-${Date.now()}@sw139.test`, password: 'Sw139-test-pass-1!', email_confirm: true });
  assert.equal(created.error, null);
  const uid = created.data.user.id;
  assert.equal((await service.from('profiles').insert({ id: uid, display_name: 'Spare', email: created.data.user.email })).error, null);
  assert.equal((await service.from('memberships').insert({ municipality_id: s.municipalityA.id, profile_id: uid, role: 'driver', status: 'active' })).error, null);
  const ok = await service.from('drivers').update({ profile_id: uid }).eq('id', spare.data.id).select('profile_id').single();
  assert.equal(ok.error, null, `el enlace legítimo debe funcionar: ${ok.error?.message}`);
  assert.equal(ok.data.profile_id, uid);
}

console.log('sw139-drivers-profile-link-adversarial: ok');
