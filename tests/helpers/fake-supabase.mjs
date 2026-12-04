// Base de datos y cliente de Supabase falsos, en memoria, para probar funciones de borde sin red (SW-122).
// Solo implementa lo que usan las funciones de registro: select/insert/update/delete con filtros simples.
export function createFakeSupabase({ tables = {}, users = [], callerId = null, fail = {}, clock = () => new Date().toISOString(), existingEmails = [] } = {}) {
  const db = {};
  for (const [name, rows] of Object.entries(tables)) db[name] = rows.map((r) => ({ ...r }));
  const events = [];
  let seq = 0;
  const failure = (table, op) => fail[`${table}:${op}`] ?? null;

  function from(table) {
    db[table] ??= [];
    const state = { op: 'select', filters: [], patch: null, rows: null, count: false, head: false, returning: false, one: null, max: null };
    const matches = (row) => state.filters.every((f) => f(row));
    async function exec() {
      const err = failure(table, state.op);
      if (err) return { data: null, error: { message: err }, count: null };
      if (state.op === 'insert') {
        const inserted = state.rows.map((r) => ({ id: `${table}-${++seq}`, created_at: clock(), ...r }));
        db[table].push(...inserted);
        events.push([`insert:${table}`, state.rows.length === 1 ? state.rows[0] : state.rows]);
        const out = inserted.map((r) => ({ ...r }));
        if (state.one) return { data: out[0] ?? null, error: null };
        return { data: state.returning ? out : null, error: null };
      }
      if (state.op === 'update') {
        const hit = db[table].filter(matches);
        for (const row of hit) Object.assign(row, state.patch);
        events.push([`update:${table}`, state.patch, hit.map((r) => r.id)]);
        const out = hit.map((r) => ({ ...r }));
        if (state.one) return { data: out[0] ?? null, error: null };
        return { data: state.returning ? out : null, error: null };
      }
      if (state.op === 'delete') {
        const keep = db[table].filter((r) => !matches(r));
        const removed = db[table].length - keep.length;
        db[table] = keep;
        events.push([`delete:${table}`, removed]);
        return { data: null, error: null };
      }
      let rows = db[table].filter(matches).map((r) => ({ ...r }));
      if (state.max != null) rows = rows.slice(0, state.max);
      if (state.head) return { data: null, error: null, count: rows.length };
      if (state.one === 'single') return rows.length === 1 ? { data: rows[0], error: null } : { data: null, error: { message: 'no single row' } };
      if (state.one === 'maybe') return { data: rows[0] ?? null, error: null };
      return { data: rows, error: null, count: state.count ? rows.length : null };
    }
    const api = {
      select(_cols, opts = {}) { state.returning = true; state.count = Boolean(opts.count); state.head = Boolean(opts.head); return api; },
      insert(rows) { state.op = 'insert'; state.rows = Array.isArray(rows) ? rows : [rows]; return api; },
      update(patch) { state.op = 'update'; state.patch = patch; return api; },
      delete() { state.op = 'delete'; return api; },
      eq(col, val) { state.filters.push((r) => r[col] === val); return api; },
      neq(col, val) { state.filters.push((r) => r[col] !== val); return api; },
      gte(col, val) { state.filters.push((r) => String(r[col]) >= String(val)); return api; },
      gt(col, val) { state.filters.push((r) => String(r[col]) > String(val)); return api; },
      is(col, val) { state.filters.push((r) => (r[col] ?? null) === val); return api; },
      in(col, vals) { state.filters.push((r) => vals.includes(r[col])); return api; },
      limit(n) { state.max = n; return api; },
      order() { return api; },
      single() { state.one = 'single'; return exec(); },
      maybeSingle() { state.one = 'maybe'; return exec(); },
      then(resolve, reject) { return exec().then(resolve, reject); }
    };
    return api;
  }

  const auth = {
    async getUser() { return callerId ? { data: { user: { id: callerId } }, error: null } : { data: { user: null }, error: { message: 'Invalid JWT' } }; },
    admin: {
      async createUser(payload) {
        events.push(['createUser', payload]);
        if (failure('auth', 'createUser')) return { data: null, error: { message: failure('auth', 'createUser') } };
        if (existingEmails.includes(payload.email)) return { data: null, error: { message: 'A user with this email address has already been registered' } };
        const user = { id: `user-${++seq}`, email: payload.email };
        users.push(user);
        return { data: { user }, error: null };
      },
      async deleteUser(id) { events.push(`deleteUser:${id}`); return { error: null }; }
    }
  };

  const client = { from, auth };
  return { client, db, events, createClient: () => client, users };
}

export const makeEnv = (extra = {}) => ({ get: (name) => ({ SUPABASE_URL: 'http://supabase.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service', ...extra })[name] });
