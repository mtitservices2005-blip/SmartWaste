// SW-139 (auditoría de seguridad A1): un despachador podía cambiar drivers.profile_id al UUID de cualquier
// usuario y luego llamar a resend-driver-invite, que reinicia la contraseña de ese usuario con service_role
// (toma de cuenta, incluido mt_superadmin). Dos defensas:
//   1) la base: solo el backend (sin sesión de usuario) puede enlazar un chofer, y solo a un usuario con
//      membresía activa de chofer en el mismo ayuntamiento;
//   2) la función: antes de reiniciar la contraseña verifica que el destino sea un chofer de ese ayuntamiento.
// Estática: no toca base de datos. La prueba real contra Postgres está en tests/integration/drivers-profile-link.test.mjs.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const dir = 'supabase/migrations';
const file = readdirSync(dir).filter((f) => /sw139/.test(f));
assert.equal(file.length, 1, 'existe exactamente una migración SW-139');
const sql = readFileSync(`${dir}/${file[0]}`, 'utf8');

assert.match(sql, /create or replace function guard_driver_profile_link\(\)/i, 'función guardia del enlace chofer→usuario');
assert.match(sql, /create trigger drivers_profile_link_guard[\s\S]*before insert or update of profile_id on drivers/i, 'trigger antes de insertar/actualizar profile_id');
assert.match(sql, /auth\.uid\(\)\s+is not null/i, 'una sesión de usuario (staff) no puede cambiar profile_id');
assert.match(sql, /from memberships[\s\S]*role\s*=\s*'driver'[\s\S]*status\s*=\s*'active'/i, 'el destino debe tener membresía activa de chofer');
assert.match(sql, /municipality_id\s*=\s*new\.municipality_id/i, 'la membresía debe ser del mismo ayuntamiento');
assert.match(sql, /set search_path\s*=\s*public/i, 'search_path fijo (hallazgo B2 de la auditoría)');
assert.doesNotMatch(sql, /security definer/i, 'la guardia no necesita SECURITY DEFINER');

const fn = readFileSync('supabase/functions/resend-driver-invite/index.ts', 'utf8');
const resetAt = fn.indexOf('updateUserById');
assert.ok(resetAt > 0, 'la función reinicia la contraseña');
const before = fn.slice(0, resetAt);
assert.match(before, /from\('memberships'\)[\s\S]*eq\('profile_id',\s*driver\.profile_id\)[\s\S]*eq\('role',\s*'driver'\)/, 'antes de reiniciar, verifica que el usuario destino sea chofer');
assert.match(before, /eq\('municipality_id',\s*driver\.municipality_id\)[\s\S]*eq\('role',\s*'driver'\)/, 'y que lo sea en el mismo ayuntamiento');

console.log('sw139-drivers-profile-link: ok');
