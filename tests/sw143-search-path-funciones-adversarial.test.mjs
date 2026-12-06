// SW-143 (auditoría B2): contra Postgres real (local Supabase). Ninguna función propia de public (excluye las de
// extensiones) debe quedar sin search_path fijo. Requiere `npx supabase start`.
import assert from 'node:assert/strict';
import pg from 'pg';
import { loadLocalSupabaseEnv } from './integration/local-supabase-env.mjs';

const env = loadLocalSupabaseEnv();
if (!env.DB_URL) throw new Error('npx supabase status -o json did not return DB_URL — cannot connect directly to Postgres.');
const db = new pg.Client({ connectionString: env.DB_URL });
await db.connect();
try {
  const { rows } = await db.query(`
    select p.oid::regprocedure::text as sig
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')
    order by 1`);
  assert.deepEqual(rows.map((r) => r.sig), [], 'funciones de public sin search_path fijo (hallazgo B2)');

  // Siguen funcionando con el search_path fijo: utilidades puras y guardia de tenant.
  const pure = (await db.query(`select fleet_try_numeric('12.5') n, fleet_try_numeric('x') bad, fleet_try_uuid('no-uuid') u, fleet_try_timestamptz('2026-12-06T10:00:00Z') t`)).rows[0];
  assert.equal(Number(pure.n), 12.5); assert.equal(pure.bad, null); assert.equal(pure.u, null); assert.ok(pure.t);
  console.log('sw143-search-path-funciones-adversarial ok');
} finally { await db.end(); }
