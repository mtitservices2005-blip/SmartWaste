// SW-122: página pública /solicitar-acceso. No crea cuentas: guarda la solicitud para que Master Admin la revise.
import { submitSignupRequest } from '../shared/municipality-signup.js';
import { renderSignupForm, renderSignupSent } from './components/signup-screens.js';

export function mountSignupRequest({ root, config = globalThis.SMARTWASTE_SUPABASE_CONFIG, fetchImpl } = {}) {
  let state = { values: {}, error: '', busy: false };
  const paint = () => { root.innerHTML = renderSignupForm(state); };
  if (!config?.url || !config?.anonKey) { root.innerHTML = '<section class="signup-card"><h1>Servicio no disponible</h1><p>El registro todavía no está activo en este sitio.</p></section>'; return; }
  paint();
  root.addEventListener('submit', async (event) => {
    const form = event.target.closest?.('[data-signup-form]');
    if (!form) return;
    event.preventDefault();
    if (state.busy) return;
    const data = Object.fromEntries(new FormData(form).entries());
    state = { values: data, error: '', busy: true }; paint();
    const result = await submitSignupRequest({ url: config.url, anonKey: config.anonKey, fetchImpl }, data, { website: data.website ?? '' });
    if (!result.ok) { state = { values: data, error: result.message, busy: false }; paint(); return; }
    root.innerHTML = renderSignupSent({ email: result.email });
  });
}

if (typeof document !== 'undefined' && document.getElementById('signupRoot')) mountSignupRequest({ root: document.getElementById('signupRoot') });
