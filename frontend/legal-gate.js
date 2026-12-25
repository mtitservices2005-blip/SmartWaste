// SW-150 (H3): portón de aceptación legal del administrador del ayuntamiento.
// Apagado por defecto: solo actúa con window.SMARTWASTE_LEGAL_ACCEPTANCE === true (se enciende cuando H2 cierre).
// Este archivo tiene la lógica pura (probada en Node); el montaje en pantalla vive en runLegalGate().
import { renderLegalDocument, LEGAL_FIELDS } from '../shared/legal-render.js';
import { pendingDocuments, sha256Hex, DECLARACION, REQUIRED_DOCUMENTS } from '../shared/legal-acceptance.js';
import { legalDataFromProfile, fetchMunicipalityProfile, saveMunicipalityProfile } from '../shared/municipality-profile.js';
import { renderLegalAcceptance } from './components/legal-acceptance-screen.js';

const FRESH_SECONDS = 240; // la función exige ≤300 s; se deja margen para el tiempo de viaje

export function shouldRequireLegal({ role, win = globalThis.window } = {}) {
  return win?.SMARTWASTE_LEGAL_ACCEPTANCE === true && win?.SMARTWASTE_DRIVER_APP !== true && role === 'municipal_admin';
}

function decodePayload(token) {
  try {
    const part = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (c) => c.charCodeAt(0))));
  } catch { return null; }
}

// Si la persona acaba de entrar (contraseña o Google hace menos de 4 min), esa misma sesión sirve de confirmación.
export function freshAuthToken(session, nowSeconds) {
  const token = session?.access_token;
  const amr = decodePayload(token)?.amr;
  if (!Array.isArray(amr)) return null;
  const ok = amr.some((a) => (a?.method === 'password' || a?.method === 'oauth') && Number.isFinite(a?.timestamp) && nowSeconds - a.timestamp >= -60 && nowSeconds - a.timestamp <= FRESH_SECONDS);
  return ok ? token : null;
}

export function reauthKind(user) {
  return user?.app_metadata?.provider === 'google' ? 'google' : 'password';
}

// Qué hacer para confirmar la identidad. Si se escribió contraseña SIEMPRE se verifica (no se ignora); la sesión recién
// iniciada solo sirve cuando no se escribió nada; con Google no hay contraseña.
export function decideReauth({ kind, password, freshToken }) {
  if (kind === 'google') return freshToken ? { action: 'use-session', token: freshToken } : { action: 'need-google' };
  if (String(password ?? '') !== '') return { action: 'sign-in' };
  return freshToken ? { action: 'use-session', token: freshToken } : { action: 'need-password' };
}

export function needsLegalAcceptance({ manifest, accepted }) {
  return pendingDocuments({ manifest, accepted, required: REQUIRED_DOCUMENTS });
}

export async function prepareDocuments({ manifest, templates, data, ids = REQUIRED_DOCUMENTS }) {
  const out = [];
  for (const id of ids) {
    const entry = manifest.documents.find((d) => d.id === id);
    const { text } = renderLegalDocument(templates[id], data);
    out.push({ id, titulo: entry.titulo, version: entry.version, text, template_sha256: entry.sha256, rendered_sha256: await sha256Hex(text) });
  }
  return out;
}

export function buildAcceptBody({ signer, declaracion, leidoCompleto, documents, reauthToken }) {
  return {
    nombre: String(signer?.nombre ?? '').replace(/\s+/g, ' ').trim(),
    cargo: String(signer?.cargo ?? '').replace(/\s+/g, ' ').trim(),
    declaracion: declaracion ? DECLARACION : '',
    leido_completo: leidoCompleto === true,
    documentos: documents.map((d) => ({ id: d.id, template_sha256: d.template_sha256, rendered_sha256: d.rendered_sha256 })),
    reauth_token: reauthToken
  };
}

export function acceptErrorMessage(status, body) {
  if (status === 401) return 'No pudimos confirmar tu identidad. Revisa tu contraseña e inténtalo de nuevo.';
  if (status === 403) return 'Solo el administrador del ayuntamiento puede aceptar estos documentos.';
  if (status === 409 && body?.error === 'documento_no_vigente') return 'Estos documentos todavía no están vigentes. Escríbenos si ves este mensaje.';
  if (status === 409 && body?.error === 'datos_ayuntamiento_incompletos') return 'Faltan datos del ayuntamiento. Complétalos para continuar.';
  if (status === 409) return 'Los documentos cambiaron mientras los leías. Se recargaron: léelos de nuevo.';
  if (status === 400) return 'Revisa tu nombre, tu cargo y la declaración, y lee los documentos hasta el final.';
  return 'No se pudo guardar la aceptación. Intenta de nuevo en un momento.';
}

async function fetchText(fetchImpl, url) {
  const res = await fetchImpl(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`No se pudo cargar ${url}`);
  return res.text();
}

// Montaje en pantalla. Devuelve una promesa que se cumple cuando el administrador acepta (o no hace falta).
// Un fallo al cargar los documentos NO deja pasar: se muestra el error y se puede reintentar.
export async function runLegalGate({ client, ctx, user, win = globalThis.window, fetchImpl = globalThis.fetch, functionUrl, doc = globalThis.document }) {
  const base = win?.SMARTWASTE_LEGAL_BASE ?? 'legal/';
  async function loadPackage() {
    const loaded = JSON.parse(await fetchText(fetchImpl, `${base}manifest.json`));
    const texts = {};
    for (const id of REQUIRED_DOCUMENTS) texts[id] = await fetchText(fetchImpl, `${base}${loaded.documents.find((d) => d.id === id).archivo}`);
    return { manifest: loaded, templates: texts };
  }
  let { manifest, templates } = await loadPackage();
  const accepted = await client.from('legal_acceptances').select('document_id, template_sha256').eq('municipality_id', ctx.municipality_id);
  if (accepted.error) throw new Error('No se pudo comprobar la aceptación');
  const pending = needsLegalAcceptance({ manifest, accepted: accepted.data ?? [] });
  if (!pending.length) return;
  const host = doc.createElement('div');
  host.className = 'sw-legal-overlay';
  doc.body.appendChild(host);
  const draftKey = `sw-legal-draft:${user?.id}`;
  const store = win?.sessionStorage;
  let savedSigner = null;
  try { savedSigner = JSON.parse(store?.getItem(draftKey) ?? 'null'); } catch { savedSigner = null; }
  const state = { signer: { nombre: String(savedSigner?.nombre ?? ''), cargo: String(savedSigner?.cargo ?? '') }, error: '', busy: false, read: new Set(), declared: false, profile: null, draft: null, loadError: false };
  const keepDraft = () => { try { store?.setItem(draftKey, JSON.stringify(state.signer)); } catch { /* sin almacenamiento: se pierde el borrador, nada más */ } };

  async function load() {
    const result = await fetchMunicipalityProfile(client, ctx.municipality_id);
    // Un error de lectura NO se trata como "perfil vacío": guardar encima borraría logo, teléfono y firmantes.
    state.loadError = !result.ok;
    if (result.ok) state.profile = result.profile;
  }
  const dataNow = () => legalDataFromProfile(state.profile);
  const formData = () => legalDataFromProfile(state.draft ?? state.profile);
  const missing = () => LEGAL_FIELDS.filter((f) => !dataNow()[f]);

  return new Promise((resolve) => {
    async function paint(pendingDocs) {
      if (state.loadError) {
        host.innerHTML = '<section class="sw-legal" role="alert"><h1>No pudimos leer los datos del ayuntamiento</h1><p>Revisa tu conexión e inténtalo de nuevo. No se guardó nada.</p><button type="button" class="sw-btn sw-btn--primary" data-legal-retry>Reintentar</button></section>';
        host.querySelector('[data-legal-retry]')?.addEventListener('click', () => load().then(() => paint()).catch(() => paint()));
        return;
      }
      const docs = missing().length ? [] : await prepareDocuments({ manifest, templates, data: dataNow(), ids: REQUIRED_DOCUMENTS });
      const allRead = docs.every((d) => state.read.has(d.id));
      host.innerHTML = renderLegalAcceptance({ documents: docs, errorMessage: state.error, busy: state.busy, missing: missing(), data: formData(), reauth: reauthKind(user), signer: state.signer, declaracion: DECLARACION,
        canSubmit: allRead && state.declared && state.signer.nombre.trim().length > 0 && state.signer.cargo.trim().length > 0 });
      host.querySelectorAll('[data-legal-doc]').forEach((el) => {
        const mark = () => { if (el.scrollTop + el.clientHeight >= el.scrollHeight - 4) { state.read.add(el.dataset.legalDoc); refreshButton(docs); } };
        el.addEventListener('scroll', mark); mark();
      });
      const form = host.querySelector('[data-legal-form]');
      form?.querySelector('[name="nombre"]')?.addEventListener('input', (ev) => { state.signer.nombre = ev.target.value; keepDraft(); refreshButton(docs); });
      form?.querySelector('[name="cargo"]')?.addEventListener('input', (ev) => { state.signer.cargo = ev.target.value; keepDraft(); refreshButton(docs); });
      form?.querySelector('[data-legal-declaration]')?.addEventListener('change', (ev) => { state.declared = ev.target.checked; refreshButton(docs); });
      if (state.declared) form?.querySelector('[data-legal-declaration]')?.setAttribute('checked', '');
      host.querySelector('[data-legal-submit]')?.addEventListener('click', () => submit(docs));
      host.querySelector('[data-legal-google]')?.addEventListener('click', async () => {
        keepDraft();
        const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${win.location.origin}${win.location.pathname}`, queryParams: { prompt: 'select_account' } } });
        if (error) { state.error = 'No se pudo abrir Google. Inténtalo de nuevo.'; await paint(); }
      });
      host.querySelector('[data-legal-save]')?.addEventListener('click', saveData);
    }
    function refreshButton(docs) {
      const btn = host.querySelector('[data-legal-submit]');
      if (!btn) return;
      const ok = docs.every((d) => state.read.has(d.id)) && state.declared && state.signer.nombre.trim() && state.signer.cargo.trim();
      btn.disabled = !ok || state.busy;
    }
    async function saveData() {
      const edited = { ...state.profile };
      const map = { nombre_oficial: 'officialName', domicilio: 'address', representante_nombre: 'legalRepName', representante_cargo: 'legalRepRole', contacto_responsable: 'legalContact' };
      host.querySelectorAll('[data-legal-field]').forEach((el) => { edited[map[el.dataset.legalField]] = el.value; });
      state.draft = edited; state.busy = true; state.error = ''; await paint();
      const result = await saveMunicipalityProfile(client, ctx.municipality_id, edited);
      state.busy = false;
      if (result.ok) { state.profile = result.profile; state.draft = null; } else state.error = result.error.message; // el borrador se conserva
      await paint();
    }
    async function submit(docs) {
      state.busy = true; state.error = ''; refreshButton(docs);
      try {
        const now = Math.floor(Date.now() / 1000);
        const session = (await client.auth.getSession()).data?.session;
        const decision = decideReauth({ kind: reauthKind(user), password: host.querySelector('[name="password"]')?.value ?? '', freshToken: freshAuthToken(session, now) });
        let token = decision.token;
        if (decision.action === 'need-password') { state.error = 'Escribe tu contraseña para confirmar que eres tú.'; state.busy = false; await paint(); return; }
        if (decision.action === 'need-google') { state.error = 'Pasó mucho tiempo. Toca "Confirmar con Google"; tus datos escritos se conservan, pero tendrás que leer los documentos de nuevo.'; state.busy = false; await paint(); return; }
        if (decision.action === 'sign-in') {
          const signIn = await client.auth.signInWithPassword({ email: user.email, password: host.querySelector('[name="password"]')?.value ?? '' });
          if (signIn.error) { state.error = acceptErrorMessage(401, {}); state.busy = false; await paint(); return; }
          token = signIn.data?.session?.access_token;
        }
        const current = (await client.auth.getSession()).data?.session;
        const res = await fetchImpl(functionUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${current?.access_token ?? token}` },
          body: JSON.stringify(buildAcceptBody({ signer: state.signer, declaracion: state.declared, leidoCompleto: true, documents: docs, reauthToken: token })) });
        const payload = await res.json().catch(() => ({}));
        if (res.status === 201) { try { store?.removeItem(draftKey); } catch { /* nada */ } host.remove(); resolve(); return; }
        if (res.status === 409) {
          // Los textos pueden haber cambiado: se vuelve a bajar todo, hay que releer y volver a marcar la declaración.
          state.read.clear(); state.declared = false;
          try { ({ manifest, templates } = await loadPackage()); } catch { /* si falla, se muestra el error genérico */ }
          await load();
        }
        state.error = acceptErrorMessage(res.status, payload);
      } catch { state.error = acceptErrorMessage(503, {}); }
      state.busy = false; await paint();
    }
    load().then(() => paint()).catch(() => { state.loadError = true; paint(); });
  });
}
