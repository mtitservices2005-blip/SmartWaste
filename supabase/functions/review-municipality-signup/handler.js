// SW-122: Master Admin aprueba o rechaza una solicitud de acceso. Aprobar genera una invitación de un solo uso (vence en
// 7 días): el token se devuelve UNA vez a quien aprueba y en la base solo queda su hash. Solo mt_superadmin activo.
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type'
};
const INVITATION_DAYS = 7;
const DAY = 24 * 3600000;

function json(body, status) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateInvitationToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return `swi_${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

export function createReviewSignupHandler({ createClient, env, now = () => new Date() }) {
  return async function handle(req) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'Missing Authorization header' }, 401);
    const supabaseUrl = env.get('SUPABASE_URL');
    const serviceRoleKey = env.get('SUPABASE_SERVICE_ROLE_KEY');
    const anonKey = env.get('SUPABASE_ANON_KEY');
    if (!supabaseUrl || !serviceRoleKey || !anonKey) return json({ error: 'Function is missing required environment configuration' }, 500);

    const body = await req.json().catch(() => null);
    const requestId = typeof body?.request_id === 'string' ? body.request_id.trim() : '';
    const action = body?.action;
    if (!requestId || (action !== 'approve' && action !== 'reject')) return json({ error: 'request_id y action (approve o reject) son obligatorios' }, 400);
    const note = typeof body?.note === 'string' ? body.note.replace(/\s+/g, ' ').trim().slice(0, 300) : '';

    const callerClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
    const { data: userData, error: userError } = await callerClient.auth.getUser();
    if (userError || !userData?.user) return json({ error: 'Invalid or expired session' }, 401);

    const db = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });
    const membership = await db.from('memberships').select('role').eq('profile_id', userData.user.id).eq('role', 'mt_superadmin').eq('status', 'active').limit(1).maybeSingle();
    if (membership.error) return json({ error: membership.error.message }, 500);
    if (!membership.data) return json({ error: 'Caller is not authorized to review signup requests' }, 403);

    const found = await db.from('municipality_signup_requests').select('id, status').eq('id', requestId).maybeSingle();
    if (found.error) return json({ error: found.error.message }, 500);
    if (!found.data) return json({ error: 'Solicitud no encontrada' }, 404);
    const status = found.data.status;
    const nowIso = now().toISOString();

    // Vence cualquier enlace sin usar de esta solicitud (al rechazar o al generar uno nuevo).
    const expireOpenInvitations = () => db.from('municipality_invitations').update({ expires_at: nowIso }).eq('request_id', requestId).is('used_at', null);

    if (action === 'reject') {
      if (status === 'completed') return json({ error: 'La solicitud ya se completó y no se puede rechazar' }, 409);
      const expired = await expireOpenInvitations();
      if (expired.error) return json({ error: expired.error.message }, 500);
      const updated = await db.from('municipality_signup_requests').update({ status: 'rejected', reviewed_by: userData.user.id, reviewed_at: nowIso, review_note: note || null }).eq('id', requestId);
      if (updated.error) return json({ error: updated.error.message }, 500);
      return json({ ok: true, status: 'rejected' }, 200);
    }

    if (status !== 'pending' && status !== 'approved') return json({ error: 'Esta solicitud ya no se puede aprobar' }, 409);
    const expired = await expireOpenInvitations();
    if (expired.error) return json({ error: expired.error.message }, 500);
    const token = generateInvitationToken();
    const expiresAt = new Date(now().getTime() + INVITATION_DAYS * DAY).toISOString();
    const invitation = await db.from('municipality_invitations').insert({ request_id: requestId, token_hash: await sha256Hex(token), expires_at: expiresAt, created_by: userData.user.id }).select('id').single();
    if (invitation.error) return json({ error: invitation.error.message }, 500);
    const updated = await db.from('municipality_signup_requests').update({ status: 'approved', reviewed_by: userData.user.id, reviewed_at: nowIso }).eq('id', requestId);
    if (updated.error) return json({ error: updated.error.message }, 500);
    return json({ ok: true, status: 'approved', token, expires_at: expiresAt }, 200);
  };
}
