// SW-150 (H3): registra la aceptación de los documentos legales por el administrador del ayuntamiento.
// El llamador se identifica con su propio JWT; service_role vive solo dentro de la función.
// Escribe un eslabón por documento en legal_acceptances (solo inserción, encadenado por huella).
import { REQUIRED_DOCUMENTS, validateSigner, chainHash, sha256Hex } from '../../../shared/legal-acceptance.js';
import { renderLegalDocument, LEGAL_FIELDS } from '../../../shared/legal-render.js';
import { legalDataFromProfile } from '../../../shared/municipality-profile.js';
import { buildReceiptEmail, sendViaResend } from '../../../shared/legal-email.js';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type'
};
const MAX_REAUTH_AGE_SECONDS = 300;
const MAX_CHAIN_ATTEMPTS = 5;
const AUTH_METHODS = { password: 'password', oauth: 'google' };

function json(body, status) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

// Los textos llegan ya normalizados (legal-bundle.js); aquí solo se generan con los datos del ayuntamiento.
function decodePayload(token) {
  try {
    const part = String(token).split('.')[1];
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))));
  } catch { return null; }
}

// Devuelve el método ('password' | 'google') si la sesión nueva es del mismo usuario y es reciente; si no, null.
async function verifyReauth({ createClient, env, token, userId, nowSeconds }) {
  if (typeof token !== 'string' || token.split('.').length !== 3) return null;
  const client = createClient(env.get('SUPABASE_URL'), env.get('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data, error } = await client.auth.getUser();
  if (error || data?.user?.id !== userId) return null;
  const payload = decodePayload(token);
  const amr = Array.isArray(payload?.amr) ? payload.amr : [];
  const fresh = amr
    .filter((a) => AUTH_METHODS[a?.method] && Number.isFinite(a?.timestamp) && nowSeconds - a.timestamp >= -60 && nowSeconds - a.timestamp <= MAX_REAUTH_AGE_SECONDS)
    .sort((a, b) => b.timestamp - a.timestamp)[0];
  return fresh ? AUTH_METHODS[fresh.method] : null;
}

function clip(value, max) {
  const text = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
  return text || null;
}

export function createAcceptLegalHandler({ createClient, env, manifest, templates, now = () => new Date(), fetchImpl = globalThis.fetch }) {
  return async function handle(req) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

    const authorization = req.headers.get('Authorization');
    if (!authorization?.startsWith('Bearer ')) return json({ error: 'No autenticado' }, 401);
    const url = env.get('SUPABASE_URL');
    const caller = createClient(url, env.get('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: authorization } } });
    const { data: userData, error: userError } = await caller.auth.getUser();
    const user = userData?.user;
    if (userError || !user?.id) return json({ error: 'No autenticado' }, 401);

    const service = createClient(url, env.get('SUPABASE_SERVICE_ROLE_KEY'));
    const { data: membership, error: membershipError } = await service.from('memberships')
      .select('municipality_id, role').eq('profile_id', user.id).eq('role', 'municipal_admin').eq('status', 'active').limit(1).maybeSingle();
    if (membershipError) return json({ error: 'No se pudo verificar el rol' }, 503);
    if (!membership || membership.role !== 'municipal_admin') return json({ error: 'Solo el administrador del ayuntamiento puede aceptar' }, 403);
    const municipalityId = membership.municipality_id;

    let body;
    try { body = await req.json(); } catch { return json({ error: 'Cuerpo inválido' }, 400); }
    const signer = validateSigner({ nombre: body?.nombre, cargo: body?.cargo, declaracion: body?.declaracion, leidoCompleto: body?.leido_completo });
    if (!signer.ok) return json({ error: 'Datos del firmante inválidos', detalles: signer.errors }, 400);
    const nombre = String(body.nombre).replace(/\s+/g, ' ').trim();
    const cargo = String(body.cargo).replace(/\s+/g, ' ').trim();

    const when = now();
    const authMethod = await verifyReauth({ createClient, env, token: body?.reauth_token, userId: user.id, nowSeconds: Math.floor(when.getTime() / 1000) });
    if (!authMethod) return json({ error: 'Confirma tu identidad de nuevo para aceptar' }, 401);

    const sent = Array.isArray(body.documentos) ? body.documentos : [];
    const byId = new Map(sent.map((d) => [d?.id, d]));
    if (REQUIRED_DOCUMENTS.some((id) => !byId.has(id))) return json({ error: 'Faltan documentos obligatorios' }, 400);

    const { data: settingsRow, error: settingsError } = await service.from('municipality_settings')
      .select('settings').eq('municipality_id', municipalityId).maybeSingle();
    if (settingsError) return json({ error: 'No se pudieron leer los datos del ayuntamiento' }, 503);
    const data = legalDataFromProfile(settingsRow?.settings?.profile);
    const faltan = LEGAL_FIELDS.filter((f) => !data[f]);
    if (faltan.length) return json({ error: 'datos_ayuntamiento_incompletos', faltan }, 409);

    const records = [];
    for (const id of REQUIRED_DOCUMENTS) {
      const entry = manifest?.documents?.find((d) => d?.id === id);
      const template = templates?.[id];
      const shown = byId.get(id);
      if (!entry || typeof template !== 'string') return json({ error: 'documento_no_disponible', documento: id }, 409);
      if (entry.estado !== 'vigente' || Number(entry.pendientes ?? 0) > 0) return json({ error: 'documento_no_vigente', documento: id }, 409);
      if (shown.template_sha256 !== entry.sha256) return json({ error: 'documento_cambio', documento: id }, 409);
      const { text, missing } = renderLegalDocument(template, data);
      if (missing.length) return json({ error: 'datos_ayuntamiento_incompletos', faltan: missing }, 409);
      const renderedSha = await sha256Hex(text);
      if (shown.rendered_sha256 !== renderedSha) return json({ error: 'documento_cambio', documento: id }, 409);
      records.push({
        municipality_id: municipalityId, user_id: user.id, email: user.email ?? '',
        signer_name: nombre, signer_role: cargo,
        document_id: id, document_version: String(entry.version), document_sha256: renderedSha, template_sha256: entry.sha256,
        rendered_data: data, accepted_at: when.toISOString(),
        ip: clip(req.headers.get('x-forwarded-for')?.split(',')[0], 64), user_agent: clip(req.headers.get('user-agent'), 300),
        auth_method: authMethod, read_to_end: true
      });
    }

    const ids = [];
    const saved = [];
    for (const record of records) {
      let done = false;
      for (let attempt = 0; attempt < MAX_CHAIN_ATTEMPTS && !done; attempt++) {
        const { data: head, error: headError } = await service.from('legal_acceptances')
          .select('record_hash').eq('municipality_id', municipalityId).order('created_at', { ascending: false }).limit(1).maybeSingle();
        if (headError) return json({ error: 'No se pudo guardar la aceptación' }, 503);
        const prevHash = head?.record_hash ?? null;
        const row = { ...record, prev_hash: prevHash };
        row.record_hash = await chainHash(prevHash, row);
        const { data: inserted, error: insertError } = await service.from('legal_acceptances').insert(row).select('id').single();
        if (!insertError) { ids.push(inserted.id); saved.push({ ...row, id: inserted.id }); done = true; continue; }
        if (insertError.code !== '23505') return json({ error: 'No se pudo guardar la aceptación' }, 503);
      }
      if (!done) return json({ error: 'No se pudo guardar la aceptación, intenta de nuevo' }, 503);
    }

    // Correo de constancia: mejor esfuerzo. Si falla o no está configurado, la aceptación ya guardada se conserva.
    let correoEnviado = false;
    const apiKey = env.get('RESEND_API_KEY');
    if (apiKey) {
      try {
        const message = buildReceiptEmail({ records: saved, documents: manifest?.documents ?? [], from: env.get('LEGAL_FROM_EMAIL') || 'SmartWaste <onboarding@resend.dev>', to: [user.email, env.get('LEGAL_NOTIFY_EMAIL')] });
        correoEnviado = (await sendViaResend({ fetchImpl, apiKey, message })).ok;
      } catch { correoEnviado = false; }
    }
    return json({ constancia_id: ids[0], registros: ids, correo_enviado: correoEnviado }, 201);
  };
}
