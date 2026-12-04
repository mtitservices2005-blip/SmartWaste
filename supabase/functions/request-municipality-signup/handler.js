// SW-122: recibe la solicitud de acceso de un ayuntamiento (pública, sin sesión). NO crea cuentas ni ayuntamientos:
// solo guarda la solicitud para que Master Admin la apruebe. Antispam: campo trampa, límite por IP/correo/día y tope global.
// De la IP solo se guarda un hash. El aviso por correo (Resend) es de mejor esfuerzo: si falla, la solicitud igual queda guardada.
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type'
};
const MAX_BODY = 5000;
const HOUR = 3600000;
const LIMIT_PER_IP_HOUR = 5;
const LIMIT_PER_EMAIL_DAY = 3;
const LIMIT_GLOBAL_DAY = 100;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function json(body, status, extra = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json', ...extra } });
}

const clean = (value, max) => String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max + 1);

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Valida y normaliza el cuerpo. Nunca lanza.
export function validateSignupPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'Los datos de la solicitud no son válidos.' };
  const municipalityName = clean(body.municipality_name, 120);
  const contactName = clean(body.contact_name, 120);
  const contactEmail = clean(body.contact_email, 160).toLowerCase();
  const contactPhone = clean(body.contact_phone, 40);
  const contactRole = clean(body.contact_role, 80);
  if (municipalityName.length < 3 || municipalityName.length > 120) return { ok: false, error: 'Escribe el nombre del ayuntamiento.' };
  if (contactName.length < 2 || contactName.length > 120) return { ok: false, error: 'Escribe tu nombre.' };
  if (!EMAIL_RE.test(contactEmail) || contactEmail.length > 160) return { ok: false, error: 'El correo no parece válido.' };
  if (contactPhone.length > 40) return { ok: false, error: 'El teléfono es demasiado largo.' };
  if (contactRole.length > 80) return { ok: false, error: 'El cargo es demasiado largo.' };
  return { ok: true, value: { municipality_name: municipalityName, contact_name: contactName, contact_email: contactEmail, contact_phone: contactPhone || null, contact_role: contactRole || null } };
}

function clientIp(req) {
  const forwarded = req.headers.get('x-forwarded-for');
  const first = forwarded ? forwarded.split(',')[0].trim() : '';
  return first || req.headers.get('cf-connecting-ip') || req.headers.get('x-real-ip') || 'unknown';
}

async function notifyByEmail({ env, fetchImpl, value }) {
  const apiKey = env.get('RESEND_API_KEY');
  const to = env.get('SIGNUP_NOTIFY_EMAIL');
  if (!apiKey || !to) return;
  const from = env.get('SIGNUP_FROM_EMAIL') || 'SmartWaste <onboarding@resend.dev>';
  const text = [
    'Nueva solicitud de acceso a SmartWaste.', '',
    `Ayuntamiento: ${value.municipality_name}`, `Contacto: ${value.contact_name}`, `Correo: ${value.contact_email}`,
    value.contact_phone ? `Teléfono: ${value.contact_phone}` : '', value.contact_role ? `Cargo: ${value.contact_role}` : '', '',
    'Entra a Master Admin para aprobarla o rechazarla.'
  ].filter((line, i, all) => line !== '' || (i > 0 && all[i - 1] !== '')).join('\n');
  try {
    await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject: `Solicitud de acceso: ${value.municipality_name}`, text })
    });
  } catch { /* mejor esfuerzo: la solicitud ya quedó guardada */ }
}

export function createRequestSignupHandler({ createClient, env, now = () => new Date(), fetchImpl = (...args) => fetch(...args) }) {
  return async function handle(req) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, { Allow: 'POST' });

    const supabaseUrl = env.get('SUPABASE_URL');
    const serviceRoleKey = env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !serviceRoleKey) return json({ error: 'Function is missing required environment configuration' }, 500);

    const raw = await req.text().catch(() => '');
    if (raw.length > MAX_BODY) return json({ error: 'La solicitud es demasiado grande.' }, 413);
    let body = null;
    try { body = JSON.parse(raw); } catch { return json({ error: 'La solicitud no es JSON válido.' }, 400); }

    // Campo trampa: las personas no lo ven ni lo llenan. Si viene lleno, se finge éxito y no se guarda nada.
    if (body && typeof body === 'object' && String(body.website ?? '').trim() !== '') return json({ ok: true }, 200);

    const check = validateSignupPayload(body);
    if (!check.ok) return json({ error: check.error }, 400);
    const { value } = check;

    const db = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });
    const ipHash = await sha256Hex(`${env.get('SIGNUP_IP_SALT') ?? ''}:${clientIp(req)}`);
    const sinceHour = new Date(now().getTime() - HOUR).toISOString();
    const sinceDay = new Date(now().getTime() - 24 * HOUR).toISOString();
    const tooMany = () => json({ error: 'Demasiadas solicitudes. Inténtalo de nuevo más tarde.' }, 429, { 'Retry-After': '3600' });

    const byIp = await db.from('municipality_signup_requests').select('id', { count: 'exact', head: true }).eq('ip_hash', ipHash).gte('created_at', sinceHour);
    if (!byIp.error && (byIp.count ?? 0) >= LIMIT_PER_IP_HOUR) return tooMany();
    const byEmail = await db.from('municipality_signup_requests').select('id', { count: 'exact', head: true }).eq('contact_email', value.contact_email).gte('created_at', sinceDay);
    if (!byEmail.error && (byEmail.count ?? 0) >= LIMIT_PER_EMAIL_DAY) return tooMany();
    const overall = await db.from('municipality_signup_requests').select('id', { count: 'exact', head: true }).gte('created_at', sinceDay);
    if (!overall.error && (overall.count ?? 0) >= LIMIT_GLOBAL_DAY) return tooMany();

    // Una solicitud pendiente del mismo correo no se duplica; la respuesta es la misma para no revelar nada.
    const pending = await db.from('municipality_signup_requests').select('id').eq('contact_email', value.contact_email).eq('status', 'pending').limit(1).maybeSingle();
    if (pending.error) return json({ error: 'No se pudo guardar la solicitud.' }, 500);
    if (pending.data) return json({ ok: true }, 200);

    const inserted = await db.from('municipality_signup_requests').insert({ ...value, status: 'pending', ip_hash: ipHash }).select('id').single();
    if (inserted.error) return json({ error: 'No se pudo guardar la solicitud.' }, 500);

    await notifyByEmail({ env, fetchImpl, value });
    return json({ ok: true }, 200);
  };
}
