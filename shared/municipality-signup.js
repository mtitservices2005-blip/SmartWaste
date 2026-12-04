// SW-122: registro autónomo de ayuntamientos. Lógica pura compartida por las dos páginas públicas (/solicitar-acceso y
// /registro) y por Master Admin. Las funciones públicas se llaman con la llave anon y sin sesión; la revisión usa la sesión
// del propio Master Admin. Ninguna llave privilegiada llega al navegador.
export const TRIAL_DAYS = 30;
export const TRIAL_TRUCKS = 3;
export const MIN_PASSWORD = 10;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOKEN_RE = /^swi_[0-9a-f]{64}$/;
const squash = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

export function validateSignupForm(input = {}) {
  const value = {
    municipality_name: squash(input.municipality_name), contact_name: squash(input.contact_name),
    contact_email: squash(input.contact_email).toLowerCase(), contact_phone: squash(input.contact_phone), contact_role: squash(input.contact_role)
  };
  const errors = [];
  if (value.municipality_name.length < 3) errors.push('Escribe el nombre del ayuntamiento.');
  if (value.municipality_name.length > 120) errors.push('El nombre del ayuntamiento es demasiado largo (máximo 120 letras).');
  if (value.contact_name.length < 2) errors.push('Escribe tu nombre.');
  if (value.contact_name.length > 120) errors.push('Tu nombre es demasiado largo.');
  if (!EMAIL_RE.test(value.contact_email)) errors.push('El correo no parece válido.');
  if (value.contact_phone.length > 40) errors.push('El teléfono es demasiado largo.');
  if (value.contact_role.length > 80) errors.push('El cargo es demasiado largo.');
  return { valid: errors.length === 0, errors, value };
}

export function validatePasswords(password, confirm) {
  const errors = [];
  if (String(password ?? '').length < MIN_PASSWORD) errors.push(`La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`);
  else if (password !== confirm) errors.push('Las contraseñas no coinciden.');
  return { valid: errors.length === 0, errors };
}

export function invitationLink(origin, token) { return `${String(origin ?? '').replace(/\/+$/, '')}/registro?t=${token}`; }

export function tokenFromSearch(search) {
  const t = new URLSearchParams(String(search ?? '')).get('t') ?? '';
  return TOKEN_RE.test(t) ? t : '';
}

export function signupErrorMessage(status, serverMessage = '') {
  if (status === 429) return 'Demasiadas solicitudes desde esta conexión. Inténtalo de nuevo más tarde.';
  if (status === 410) return 'Este enlace ya se usó o venció. Pide uno nuevo.';
  if (status === 404) return 'Enlace no válido.';
  if (status === 409) return serverMessage || 'Ese correo ya tiene una cuenta. Escribe a quien te envió el enlace.';
  if (status === 413) return 'Los datos enviados son demasiado grandes.';
  if (status === 400 && serverMessage) return serverMessage;
  return 'No se pudo completar la operación. Inténtalo de nuevo en unos minutos.';
}

async function callPublic({ url, anonKey, fetchImpl = (...a) => fetch(...a) }, fn, body) {
  let res;
  try {
    res = await fetchImpl(`${String(url).replace(/\/+$/, '')}/functions/v1/${fn}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', apikey: anonKey, Authorization: `Bearer ${anonKey}` }, body: JSON.stringify(body)
    });
  } catch { return { status: 0, data: null, networkError: true }; }
  let data = null;
  try { data = await res.json(); } catch { /* sin cuerpo */ }
  return { status: res.status, data };
}
const NETWORK = { ok: false, message: 'No se pudo contactar el servicio. Revisa tu conexión e inténtalo de nuevo.' };

export async function submitSignupRequest(cfg, values, { website = '' } = {}) {
  const check = validateSignupForm(values);
  if (!check.valid) return { ok: false, message: check.errors.join(' ') };
  const r = await callPublic(cfg, 'request-municipality-signup', { ...check.value, website });
  if (r.networkError) return NETWORK;
  if (r.status === 200 && r.data?.ok) return { ok: true, email: check.value.contact_email };
  return { ok: false, message: signupErrorMessage(r.status, r.data?.error) };
}

export async function checkInvitation(cfg, token) {
  if (!TOKEN_RE.test(String(token ?? ''))) return { ok: false, notFound: true, message: signupErrorMessage(404) };
  const r = await callPublic(cfg, 'redeem-municipality-invite', { token, action: 'check' });
  if (r.networkError) return NETWORK;
  if (r.status === 200 && r.data?.ok) return { ok: true, municipalityName: r.data.municipality_name ?? '', contactName: r.data.contact_name ?? '', email: r.data.contact_email ?? '', expiresAt: r.data.expires_at ?? '' };
  return { ok: false, gone: r.status === 410, notFound: r.status === 404, message: signupErrorMessage(r.status, r.data?.error) };
}

export async function redeemInvitation(cfg, { token, password, confirm, municipality_name } = {}) {
  if (!TOKEN_RE.test(String(token ?? ''))) return { ok: false, notFound: true, message: signupErrorMessage(404) };
  const pw = validatePasswords(password, confirm);
  if (!pw.valid) return { ok: false, message: pw.errors.join(' ') };
  const name = squash(municipality_name);
  if (municipality_name !== undefined && (name.length < 3 || name.length > 120)) return { ok: false, message: 'El nombre del ayuntamiento debe tener entre 3 y 120 letras.' };
  const r = await callPublic(cfg, 'redeem-municipality-invite', { token, action: 'redeem', password, ...(name ? { municipality_name: name } : {}) });
  if (r.networkError) return NETWORK;
  if (r.status === 200 && r.data?.ok) return { ok: true, email: r.data.email ?? '', municipalityName: r.data.municipality?.name ?? name, validUntil: r.data.valid_until ?? '', trucks: r.data.trucks ?? TRIAL_TRUCKS };
  return { ok: false, gone: r.status === 410, message: signupErrorMessage(r.status, r.data?.error) };
}

async function errorText(error) {
  try { const body = await error.context?.json?.(); if (body?.error) return String(body.error); } catch { /* sin cuerpo */ }
  return error?.message ?? '';
}

export async function reviewSignupRequest(client, { requestId, action, note = '', origin = '' } = {}) {
  if (!client?.functions?.invoke) return { ok: false, message: 'No hay sesión de Supabase activa.' };
  const body = { request_id: requestId, action };
  if (action === 'reject' && squash(note)) body.note = squash(note);
  const { data, error } = await client.functions.invoke('review-municipality-signup', { body });
  if (error) {
    const raw = (await errorText(error)).toLowerCase();
    if (/not authorized|forbidden|403/.test(raw)) return { ok: false, message: 'Solo Master Admin puede revisar solicitudes.' };
    if (/invalid or expired|missing authorization|401/.test(raw)) return { ok: false, message: 'Tu sesión venció. Entra de nuevo e inténtalo otra vez.' };
    if (/ya no se puede|ya se complet|409/.test(raw)) return { ok: false, message: 'Esta solicitud ya no se puede cambiar (ya se completó o se rechazó).' };
    return { ok: false, message: `No se pudo revisar la solicitud: ${raw || 'error desconocido'}` };
  }
  if (!data?.ok) return { ok: false, message: 'El servicio respondió sin aplicar el cambio. Revisa la lista antes de reintentar.' };
  if (action === 'approve') return { ok: true, status: 'approved', token: data.token, link: invitationLink(origin, data.token), expiresAt: data.expires_at };
  return { ok: true, status: 'rejected' };
}

export function sortSignupRequests(rows = []) {
  const rank = (s) => (s === 'pending' ? 0 : s === 'approved' ? 1 : 2);
  return [...rows].sort((a, b) => {
    const ra = rank(a.status); const rb = rank(b.status);
    if (ra !== rb) return ra - rb;
    const diff = String(a.created_at).localeCompare(String(b.created_at));
    return ra < 2 ? diff : -diff;
  });
}

export async function fetchSignupRequests(client) {
  if (!client?.from) return { ok: false, message: 'No hay sesión de Supabase activa.' };
  const { data, error } = await client.from('municipality_signup_requests').select('*').order('created_at', { ascending: false });
  if (error) return { ok: false, message: 'No se pudieron leer las solicitudes.' };
  return { ok: true, data: sortSignupRequests(data ?? []) };
}
