// SW-122: canje de la invitación personal. Pública (sin sesión): se autentica con el token de un solo uso que Master Admin
// generó al aprobar la solicitud. Crea ayuntamiento, administrador (con la contraseña que ELLA elige) y licencia de prueba.
// Si algo falla se deshace todo y el enlace queda libre para reintentar. service_role queda solo en esta función.
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type'
};
export const TRIAL_DAYS = 30;
export const TRIAL_TRUCKS = 3;
const MIN_PASSWORD = 10;
const MAX_PASSWORD = 72;
const TOKEN_RE = /^swi_[0-9a-f]{64}$/;
const MAX_BODY = 4000;
const GONE_MESSAGE = 'Este enlace ya se usó o venció. Pide uno nuevo.';

function json(body, status) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function municipalitySlug(name) {
  const base = name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'municipio';
  const suffix = crypto.randomUUID().replaceAll('-', '').slice(0, 8);
  return `${base}-${suffix}`;
}

async function rollback(steps) {
  for (const step of [...steps].reverse()) {
    try { await step(); } catch { /* mejor esfuerzo: se conserva el error original */ }
  }
}

export function createRedeemInviteHandler({ createClient, env, now = () => new Date() }) {
  return async function handle(req) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

    const supabaseUrl = env.get('SUPABASE_URL');
    const serviceRoleKey = env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !serviceRoleKey) return json({ error: 'Function is missing required environment configuration' }, 500);

    const raw = await req.text().catch(() => '');
    if (raw.length > MAX_BODY) return json({ error: 'La solicitud es demasiado grande.' }, 413);
    let body = null;
    try { body = JSON.parse(raw); } catch { return json({ error: 'La solicitud no es JSON válido.' }, 400); }
    const action = body?.action;
    if (action !== 'check' && action !== 'redeem') return json({ error: 'action debe ser check o redeem' }, 400);
    const token = typeof body?.token === 'string' ? body.token.trim() : '';
    if (!TOKEN_RE.test(token)) return json({ error: 'Enlace no válido.' }, 404);

    const db = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });
    const invitationLookup = await db.from('municipality_invitations').select('id, request_id, expires_at, used_at').eq('token_hash', await sha256Hex(token)).maybeSingle();
    if (invitationLookup.error) return json({ error: 'No se pudo validar el enlace.' }, 500);
    const invitation = invitationLookup.data;
    if (!invitation) return json({ error: 'Enlace no válido.' }, 404);
    const requestLookup = await db.from('municipality_signup_requests').select('id, municipality_name, contact_name, contact_email, status').eq('id', invitation.request_id).maybeSingle();
    if (requestLookup.error) return json({ error: 'No se pudo validar el enlace.' }, 500);
    const request = requestLookup.data;
    const expired = !invitation.expires_at || new Date(invitation.expires_at).getTime() <= now().getTime();
    if (!request || invitation.used_at || expired || request.status !== 'approved') return json({ error: GONE_MESSAGE }, 410);

    if (action === 'check') {
      return json({ ok: true, municipality_name: request.municipality_name, contact_name: request.contact_name, contact_email: request.contact_email, expires_at: invitation.expires_at }, 200);
    }

    const password = typeof body.password === 'string' ? body.password : '';
    if (password.length < MIN_PASSWORD || password.length > MAX_PASSWORD) return json({ error: `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.` }, 400);
    const nameInput = body.municipality_name === undefined ? request.municipality_name : String(body.municipality_name).replace(/\s+/g, ' ').trim();
    if (nameInput.length < 3 || nameInput.length > 120) return json({ error: 'El nombre del ayuntamiento debe tener entre 3 y 120 letras.' }, 400);

    // Reclama el enlace de forma atómica: dos intentos a la vez no pueden usarlo los dos, y uno que venció (rechazo o enlace nuevo
    // de Master Admin) tampoco. La solicitud se vuelve a comprobar al cerrar, porque un rechazo puede llegar durante la creación.
    const claim = await db.from('municipality_invitations').update({ used_at: now().toISOString() }).eq('id', invitation.id).is('used_at', null).gt('expires_at', now().toISOString()).select('id').maybeSingle();
    if (claim.error) return json({ error: 'No se pudo validar el enlace.' }, 500);
    if (!claim.data) return json({ error: GONE_MESSAGE }, 410);

    const completed = [];
    const fail = async (status, message) => {
      await rollback(completed);
      await db.from('municipality_invitations').update({ used_at: null }).eq('id', invitation.id);
      return json({ error: message }, status);
    };
    const GENERIC = 'No se pudo crear el ayuntamiento. No se creó nada; inténtalo de nuevo.';

    const municipalityInsert = await db.from('municipalities').insert({ name: nameInput, slug: municipalitySlug(nameInput), status: 'onboarding' }).select('*').single();
    if (municipalityInsert.error) return fail(500, GENERIC);
    const municipality = municipalityInsert.data;
    completed.push(() => db.from('municipalities').delete().eq('id', municipality.id));

    const email = request.contact_email;
    const displayName = request.contact_name || email.split('@')[0] || 'Administrador municipal';
    const createdUser = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: displayName } });
    if (createdUser.error) {
      if (/already (been )?registered|already exists|duplicate/i.test(createdUser.error.message ?? '')) return fail(409, 'Ese correo ya tiene una cuenta. Escribe a quien te envió el enlace.');
      return fail(500, GENERIC);
    }
    const userId = createdUser.data.user.id;
    completed.push(() => db.auth.admin.deleteUser(userId));

    const profileInsert = await db.from('profiles').insert({ id: userId, display_name: displayName, email }).select('*').single();
    if (profileInsert.error) return fail(500, GENERIC);
    completed.push(() => db.from('profiles').delete().eq('id', userId));

    const membershipInsert = await db.from('memberships').insert({ municipality_id: municipality.id, profile_id: userId, role: 'municipal_admin', status: 'active' }).select('*').single();
    if (membershipInsert.error) return fail(500, GENERIC);
    completed.push(() => db.from('memberships').delete().eq('id', membershipInsert.data.id));

    const validUntil = new Date(now().getTime() + TRIAL_DAYS * 86400000).toISOString().slice(0, 10);
    const licenseInsert = await db.from('municipality_licenses').insert({
      municipality_id: municipality.id, is_trial: true, valid_until: validUntil, contracted_trucks: TRIAL_TRUCKS,
      price_per_truck_year: 0, currency: 'USD', billing_mode: 'manual', grace_days: 15, suspended: false
    }).select('*').single();
    if (licenseInsert.error) return fail(500, GENERIC);
    completed.push(() => db.from('municipality_licenses').delete().eq('municipality_id', municipality.id));

    const eventInsert = await db.from('license_events').insert({
      municipality_id: municipality.id, type: 'alta', trucks_delta: TRIAL_TRUCKS, billed: true,
      detail: `Alta por registro autónomo en periodo de prueba de ${TRIAL_DAYS} días con ${TRIAL_TRUCKS} camiones`
    }).select('*').single();
    if (eventInsert.error) return fail(500, GENERIC);
    completed.push(() => db.from('license_events').delete().eq('municipality_id', municipality.id));

    const done = await db.from('municipality_signup_requests').update({ status: 'completed', municipality_id: municipality.id }).eq('id', request.id).eq('status', 'approved').select('id').maybeSingle();
    if (done.error) return fail(500, GENERIC);
    if (!done.data) return fail(410, GONE_MESSAGE);

    return json({ ok: true, municipality: { id: municipality.id, name: municipality.name ?? nameInput }, email, valid_until: validUntil, trucks: TRIAL_TRUCKS }, 200);
  };
}
