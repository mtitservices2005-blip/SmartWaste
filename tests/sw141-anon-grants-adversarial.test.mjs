// SW-141 (auditoría M1): contra Postgres real (local Supabase). `anon` no debe tener ningún privilegio de tabla
// en public salvo INSERT en citizen_reports y SELECT en sectors (SW-060), ni siquiera en una tabla nueva. Requiere `npx supabase start`.
import assert from 'node:assert/strict';
import pg from 'pg';
import { loadLocalSupabaseEnv } from './integration/local-supabase-env.mjs';

const env = loadLocalSupabaseEnv();
if (!env.DB_URL) throw new Error('npx supabase status -o json did not return DB_URL — cannot connect directly to Postgres.');
const db = new pg.Client({ connectionString: env.DB_URL });
await db.connect();
try {
  const privs = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'];
  const tables = (await db.query(`select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p')`)).rows.map((r) => r.relname);
  assert.ok(tables.includes('citizen_reports'), 'existe citizen_reports');
  const leaked = [];
  for (const t of tables) for (const p of privs) {
    const has = (await db.query('select has_table_privilege($1, $2, $3) as ok', ['anon', `public.${t}`, p])).rows[0].ok;
    const allowed = (t === 'citizen_reports' && p === 'INSERT') || (t === 'sectors' && p === 'SELECT');
    if (has !== allowed) leaked.push(`${p} ${t} (anon=${has}, esperado=${allowed})`);
  }
  assert.deepEqual(leaked, [], `anon solo debe tener INSERT en citizen_reports y SELECT en sectors:\n${leaked.join('\n')}`);

  // Una tabla nueva tampoco hereda privilegios para anon.
  await db.query('create table public.sw141_probe (id int)');
  try {
    const any = (await db.query(`select bool_or(has_table_privilege('anon','public.sw141_probe',p)) as ok from unnest(array['SELECT','INSERT','UPDATE','DELETE']) p`)).rows[0].ok;
    assert.equal(any, false, 'una tabla nueva no debe dar privilegios a anon por defecto');
  } finally { await db.query('drop table public.sw141_probe'); }

  // Intento real como anon: leer o borrar falla con permission denied (42501), antes de llegar a RLS.
  for (const stmt of ['select 1 from public.drivers limit 1', 'delete from public.drivers', 'update public.municipalities set name = name']) {
    await db.query('begin'); await db.query('set local role anon');
    await assert.rejects(db.query(stmt), (e) => e.code === '42501', `anon debe recibir permission denied en: ${stmt}`);
    await db.query('rollback');
  }
  console.log('sw141-anon-grants-adversarial ok');
} finally { await db.end(); }
