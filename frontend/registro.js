// SW-122: página pública /registro?t=<token>. El token de un solo uso llega por el enlace que aprobó Master Admin.
import { tokenFromSearch, checkInvitation, redeemInvitation } from '../shared/municipality-signup.js';
import { renderInvitePage } from './components/signup-screens.js';

export async function mountInvite({ root, config = globalThis.SMARTWASTE_SUPABASE_CONFIG, search = globalThis.location?.search ?? '', fetchImpl } = {}) {
  const gone = (message) => { root.innerHTML = renderInvitePage({ phase: 'gone', message }); };
  if (!config?.url || !config?.anonKey) return gone('El registro todavía no está activo en este sitio.');
  const cfg = { url: config.url, anonKey: config.anonKey, fetchImpl };
  const token = tokenFromSearch(search);
  if (!token) return gone('Enlace no válido. Pide uno nuevo.');
  root.innerHTML = renderInvitePage({ phase: 'loading' });
  const checked = await checkInvitation(cfg, token);
  if (!checked.ok) return gone(checked.message);
  let model = { phase: 'form', municipalityName: checked.municipalityName, contactName: checked.contactName, email: checked.email, error: '', busy: false };
  const paint = () => { root.innerHTML = renderInvitePage(model); };
  paint();
  root.addEventListener('submit', async (event) => {
    const form = event.target.closest?.('[data-invite-form]');
    if (!form) return;
    event.preventDefault();
    if (model.busy) return;
    const data = Object.fromEntries(new FormData(form).entries());
    model = { ...model, municipalityName: data.municipality_name ?? model.municipalityName, error: '', busy: true }; paint();
    const result = await redeemInvitation(cfg, { token, password: data.password, confirm: data.confirm, municipality_name: data.municipality_name });
    if (!result.ok) {
      if (result.gone || result.notFound) return gone(result.message);
      model = { ...model, error: result.message, busy: false }; paint(); return;
    }
    root.innerHTML = renderInvitePage({ phase: 'done', email: result.email, municipalityName: result.municipalityName, validUntil: result.validUntil, trucks: result.trucks, appUrl: '/' });
  });
}

if (typeof document !== 'undefined' && document.getElementById('signupRoot')) mountInvite({ root: document.getElementById('signupRoot') });
