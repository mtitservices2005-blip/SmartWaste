// SW-142 (auditoría M2): contra Postgres real (local Supabase). Un usuario autenticado (personal del ayuntamiento)
// puede insertar y leer audit_events pero NO modificar, borrar ni truncar. Requiere `npx supabase start`.
import assert from 'node:assert/strict';
import pg from 'pg';
import { loadLocalSupabaseEnv } from './integration/local-supabase-env.mjs';

const env = loadLocalSupabaseEnv();
if (!env.DB_URL) throw new Error('npx supabase status -o json did not return DB_URL — cannot connect directly to Postgres.');
const db = new pg.Client({ connectionString: env.DB_URL });
await db.connect();
try {
  const has = async (priv) => (await db.query('select has_table_privilege($1, $2, $3) as ok', ['authenticated', 'public.audit_events', priv])).rows[0].ok;
  assert.equal(await has('INSERT'), true, 'authenticated conserva INSERT (el personal registra eventos)');
  assert.equal(await has('SELECT'), true, 'authenticated conserva SELECT (el personal lee la bitácora)');
  for (const priv of ['UPDATE', 'DELETE', 'TRUNCATE']) assert.equal(await has(priv), false, `authenticated no debe tener ${priv} en audit_events`);

  const policies = (await db.query(`select cmd from pg_policies where schemaname='public' and tablename='audit_events'`)).rows.map((r) => r.cmd).sort();
  assert.deepEqual(policies, ['INSERT', 'SELECT'], 'solo políticas de INSERT y SELECT en audit_events');

  // Intento real como usuario autenticado: permission denied (42501), antes de llegar a RLS.
  for (const stmt of ['update public.audit_events set action = action', 'delete from public.audit_events', 'truncate public.audit_events']) {
    await db.query('begin'); await db.query('set local role authenticated');
    await assert.rejects(db.query(stmt), (e) => e.code === '42501', `authenticated debe recibir permission denied en: ${stmt}`);
    await db.query('rollback');
  }
  console.log('sw142-audit-events-append-only-adversarial ok');
} finally { await db.end(); }
