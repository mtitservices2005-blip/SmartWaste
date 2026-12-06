// SW-143 (auditoría de seguridad B2): 17 funciones de public (guardias de tenant, utilidades de flota, triggers)
// no fijaban search_path: el linter de Supabase (function_search_path_mutable) las marca porque un rol con permiso para
// crear objetos podría sombrear una tabla o función si el search_path del llamante lo permite. Se fija a `public`
// con ALTER FUNCTION, sin redefinir cuerpos. Estática: no toca base de datos. La prueba real contra Postgres está en
// tests/sw143-search-path-funciones-adversarial.test.mjs.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const dir = 'supabase/migrations';
const file = readdirSync(dir).filter((f) => /sw143/.test(f));
assert.equal(file.length, 1, 'existe exactamente una migración SW-143');
const sql = readFileSync(`${dir}/${file[0]}`, 'utf8');

const expected = [
  'assert_same_municipality(text, uuid, uuid)', 'current_profile_id()',
  'derive_vehicle_status(boolean, timestamp with time zone, numeric, timestamp with time zone, timestamp with time zone)',
  'fleet_caller_sees_all()', 'fleet_try_numeric(text)', 'fleet_try_timestamptz(text)', 'fleet_try_uuid(text)',
  'guard_fleet_alert_tenant()', 'guard_fuel_log_tenant()', 'guard_incident_tenant()', 'guard_route_run_tenant()',
  'guard_route_stop_tenant()', 'guard_vehicle_assignment_tenant()', 'guard_vehicle_live_state_tenant()',
  'guard_vehicle_position_tenant()', 'set_updated_at_and_version()', 'set_vehicle_live_state_status()'
];
const altered = [...sql.matchAll(/alter function\s+public\.([^;]+?)\s+set search_path\s*=\s*public\s*;/gi)].map((m) => m[1].trim());
assert.deepEqual([...altered].sort(), [...expected].sort(), 'fija search_path = public en las 17 funciones, ni más ni menos');
assert.doesNotMatch(sql, /create (or replace )?function|drop function/i, 'no redefine ni borra funciones');
assert.doesNotMatch(sql, /\b(revoke|grant)\b/i, 'no cambia permisos de EXECUTE (revocar anon en has_* rompería las políticas RLS del formulario ciudadano)');

const workflow = readFileSync('.github/workflows/tests.yml', 'utf8');
assert.match(workflow, /node tests\/sw143-search-path-funciones-adversarial\.test\.mjs/, 'el CI corre la prueba contra Postgres real');
assert.match(workflow.match(/skip_list="([^"]*)"/)[1], /sw143-search-path-funciones-adversarial/, 'el job Unit la omite (necesita Supabase local)');
console.log('sw143-search-path-funciones ok');
