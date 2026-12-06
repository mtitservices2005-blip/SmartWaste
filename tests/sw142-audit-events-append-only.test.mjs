// SW-142 (auditoría de seguridad M2): audit_events es la bitácora de auditoría, pero la política tenant_update_staff
// (y los grants de authenticated) dejaban a admin/supervisor/despachador modificar o borrar eventos ya registrados.
// Una bitácora debe ser solo de inserción. Estática: no toca base de datos. La prueba real contra Postgres está en
// tests/sw142-audit-events-append-only-adversarial.test.mjs.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const dir = 'supabase/migrations';
const file = readdirSync(dir).filter((f) => /sw142/.test(f));
assert.equal(file.length, 1, 'existe exactamente una migración SW-142');
const sql = readFileSync(`${dir}/${file[0]}`, 'utf8');

assert.match(sql, /drop policy if exists tenant_update_staff on (public\.)?audit_events/i, 'elimina la política de UPDATE del personal');
assert.match(sql, /revoke\s+update\s*,\s*delete\s*,\s*truncate\s+on\s+(public\.)?audit_events\s+from\s+authenticated/i, 'revoca UPDATE/DELETE/TRUNCATE a authenticated');
assert.doesNotMatch(sql, /create policy[\s\S]*on (public\.)?audit_events[\s\S]*for (update|delete|all)/i, 'no crea políticas de UPDATE/DELETE');
assert.doesNotMatch(sql, /(drop|revoke)[^;]*\b(insert|select)\b[^;]*audit_events/i, 'no quita INSERT ni SELECT: el personal sigue registrando y leyendo');
assert.doesNotMatch(sql, /drop table|truncate\s+table|delete from/i, 'no borra datos');

const workflow = readFileSync('.github/workflows/tests.yml', 'utf8');
assert.match(workflow, /node tests\/sw142-audit-events-append-only-adversarial\.test\.mjs/, 'el CI corre la prueba contra Postgres real');
assert.match(workflow.match(/skip_list="([^"]*)"/)[1], /sw142-audit-events-append-only-adversarial/, 'el job Unit la omite (necesita Supabase local)');
console.log('sw142-audit-events-append-only ok');
