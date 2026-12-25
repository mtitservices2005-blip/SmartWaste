// H3 / Tarea 2: la migración de legal_acceptances (prueba estática del SQL; las pruebas contra Postgres real viven en tests/integration).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const file = readdirSync('supabase/migrations').find((f) => /sw150_legal_acceptances\.sql$/.test(f));
assert.ok(file, 'existe la migración sw150_legal_acceptances');
const sql = readFileSync(`supabase/migrations/${file}`, 'utf8');
const has = (re, msg) => assert.match(sql, re, msg);

has(/create table if not exists (public\.)?legal_acceptances/i, 'crea la tabla');
for (const col of ['municipality_id', 'user_id', 'email', 'signer_name', 'signer_role', 'document_id', 'document_version', 'document_sha256', 'template_sha256', 'rendered_data', 'accepted_at', 'ip', 'user_agent', 'auth_method', 'read_to_end', 'prev_hash', 'record_hash']) {
  assert.match(sql, new RegExp(`\\b${col}\\b`), `columna ${col}`);
}
has(/references municipalities\(id\)/i, 'municipio con llave foránea');
has(/enable row level security/i, 'RLS activada');
has(/revoke all on (public\.)?legal_acceptances from anon, authenticated/i, 'la app no escribe ni lee directo');
has(/grant select on (public\.)?legal_acceptances to authenticated/i, 'solo lectura para usuarios');
assert.ok(!/grant\s+(insert|update|delete|all)[^;]*legal_acceptances[^;]*(authenticated|anon)/i.test(sql), 'ningún GRANT de escritura a la app');
has(/has_municipality_role\(municipality_id, array\['municipal_admin'\]\)/i, 'lectura solo del administrador de su municipio');
assert.ok(!/create policy[^;]*for (insert|update|delete|all)/i.test(sql), 'sin políticas de escritura');
has(/before update or delete on (public\.)?legal_acceptances/i, 'trigger contra UPDATE y DELETE');
has(/before truncate on (public\.)?legal_acceptances/i, 'trigger contra TRUNCATE');
has(/legal_acceptances_append_only/, 'nombre de la función de solo inserción');
has(/raise exception 'legal_acceptances_append_only'/i);
has(/unique[^;]*\(municipality_id, coalesce\(prev_hash, ''\)\)|unique index[^;]*\(municipality_id, \(coalesce\(prev_hash, ''\)\)\)/i, 'un solo sucesor por eslabón (cadena sin bifurcaciones)');
has(/record_hash text not null unique|unique[^;]*\(record_hash\)/i, 'huella del registro única');
has(/check \(read_to_end\)|read_to_end boolean not null check \(read_to_end\)/i, 'solo se guarda si leyó hasta el final');
has(/\^\[0-9a-f\]\{64\}\$/, 'las huellas son SHA-256 hex');
has(/auth_method text not null check \(auth_method in \('password', 'google'\)\)/i);
has(/accepted_at[^;]*now\(\)/i, 'la fecha se valida contra el reloj de la base');
console.log('legal-acceptances-migration ok');
