// SW-141 (auditoría de seguridad M1): la migración sw020 dio SELECT/INSERT/UPDATE/DELETE a `anon` en TODAS
// las tablas de public (y como privilegio por defecto de las futuras). Hoy solo las políticas RLS lo frenan:
// una sola política RLS mal escrita expondría la tabla a cualquier visitante anónimo. Mínimo privilegio:
// `anon` solo conserva INSERT en citizen_reports y SELECT en sectors (el formulario ciudadano, SW-060). Estática: no toca base de datos.
// La prueba real contra Postgres está en tests/sw141-anon-grants-adversarial.test.mjs.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const dir = 'supabase/migrations';
const file = readdirSync(dir).filter((f) => /sw141/.test(f));
assert.equal(file.length, 1, 'existe exactamente una migración SW-141');
const sql = readFileSync(`${dir}/${file[0]}`, 'utf8');

assert.match(sql, /revoke all on all tables in schema public from anon/i, 'revoca todo a anon en las tablas existentes');
assert.match(sql, /alter default privileges in schema public revoke all on tables from anon/i, 'revoca el privilegio por defecto para tablas futuras');
assert.match(sql, /grant insert on public\.citizen_reports to anon/i, 'anon conserva INSERT en citizen_reports');
const grants = [...sql.matchAll(/grant\s+([a-z, ]+?)\s+on\s+(?:table\s+)?([\w.]+)\s+to\s+anon/gi)].map((m) => `${m[1].trim().toLowerCase()} ${m[2].toLowerCase()}`);
assert.deepEqual(grants, ['insert public.citizen_reports', 'select public.sectors'], 'los únicos grants a anon son INSERT en citizen_reports y SELECT en sectors (SW-060)');
assert.doesNotMatch(sql, /to\s+(authenticated|service_role)/i, 'no cambia los permisos de authenticated ni service_role');
assert.doesNotMatch(sql, /drop (table|policy)/i, 'no borra tablas ni políticas');

const workflow = readFileSync('.github/workflows/tests.yml', 'utf8');
assert.match(workflow, /node tests\/sw141-anon-grants-adversarial\.test\.mjs/, 'el CI corre la prueba contra Postgres real');
assert.match(workflow.match(/skip_list="([^"]*)"/)[1], /sw141-anon-grants-adversarial/, 'el job Unit la omite (necesita Supabase local)');
console.log('sw141-anon-grants ok');
