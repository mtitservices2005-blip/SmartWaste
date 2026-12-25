// H5: ayuda contextual. Un icono "?" discreto en el riel abre, en otra pestaña, el artículo de la pantalla
// actual. El mapa pantalla→artículo es docs/ayuda/ayuda-map.json (publicado como /ayuda/ayuda-map.json).
// Sin ventanas emergentes y sin enviar nada a ningún servidor: solo se lee un archivo estático.
// Si el mapa no carga, o la pantalla no tiene artículo, el icono se queda oculto.
const TOP_LEVEL = ['resumen', 'supervisor', 'ciudadania', 'impacto', 'configuracion', 'master'];
const OPS_VIEWS = ['mapa', 'rutas', 'flota', 'incidencias', 'basura', 'descargas', 'estadisticas'];
export const SCREEN_KEYS = [...TOP_LEVEL, ...OPS_VIEWS.map((v) => `operaciones/${v}`)];
const MAP_URL = './ayuda/ayuda-map.json';
const SAFE_ID = /^[a-z0-9-]+$/;

// Misma regla que el riel y app.js: sin hash válido → resumen; #operaciones sin vista válida → mapa.
export function screenKey(hash = '') {
  const [id, view] = String(hash).replace(/^#/, '').split('/');
  if (id === 'operaciones') return `operaciones/${OPS_VIEWS.includes(view) ? view : OPS_VIEWS[0]}`;
  return TOP_LEVEL.includes(id) ? id : 'resumen';
}

export function helpHrefFor(hash, map) {
  if (!map || typeof map !== 'object' || Array.isArray(map)) return null;
  const key = screenKey(hash);
  if (!Object.prototype.hasOwnProperty.call(map, key)) return null;
  const id = map[key];
  return typeof id === 'string' && SAFE_ID.test(id) ? `./ayuda/${id}.html` : null;
}

export async function mountContextualHelp({ document: doc, window: win, fetchImpl }) {
  const link = doc.getElementById('swHelp');
  if (!link || typeof fetchImpl !== 'function') return;
  let map = null;
  try {
    const res = await fetchImpl(MAP_URL);
    if (!res?.ok) return;
    map = await res.json();
  } catch { return; }
  if (!map || typeof map !== 'object') return;
  const update = () => {
    const href = helpHrefFor(win.location.hash, map);
    if (href) { link.setAttribute('href', href); link.removeAttribute('hidden'); }
    else { link.removeAttribute('href'); link.setAttribute('hidden', ''); }
  };
  update();
  win.addEventListener('hashchange', update);
}
