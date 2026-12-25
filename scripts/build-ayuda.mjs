// H4: genera el centro de ayuda (HTML estático + buscador del lado del navegador) desde docs/ayuda/*.md.
// Se usa en el build de Vercel (todo, a dist/ayuda) y en el del APK (solo el conductor, sin internet, a mobile/www/ayuda).
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseArticle, validateArticle, markdownToHtml, searchNormalize, escapeHtml } from './ayuda-lib.mjs';

export const SECCIONES = {
  1: 'Empezar', 2: 'Primeros pasos del ayuntamiento', 3: 'Rutas y corridas', 4: 'Reportes y ahorros', 5: 'Licencia',
  6: 'App del conductor', 7: 'Reportes de basura acumulada', 8: 'Ciudadanos', 9: 'Problemas frecuentes', 10: 'Privacidad y seguridad'
};
const PARA = { todos: 'Todos', administrador: 'Administrador', despachador: 'Despachador', conductor: 'Conductor' };

const CSS = `:root { color-scheme: light dark; --bg:#f6f8f7; --fg:#14201b; --muted:#53635b; --card:#fff; --line:#d5dfda; --accent:#0f7b4f; }
    @media (prefers-color-scheme: dark) { :root { --bg:#0f1714; --fg:#e6efea; --muted:#9db0a6; --card:#16211c; --line:#2a3a33; --accent:#4cc38a; } }
    body { margin:0; background:var(--bg); color:var(--fg); font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; }
    main { max-width:760px; margin:0 auto; padding:24px 16px 64px; }
    h1 { font-size:1.7rem; margin:0 0 4px; } h2 { font-size:1.15rem; margin:32px 0 8px; color:var(--accent); } h3 { font-size:1rem; margin:20px 0 6px; }
    p, li { max-width:68ch; } .meta { color:var(--muted); margin:0 0 24px; font-size:.9rem; }
    a { color:var(--accent); } ul.lista { list-style:none; padding:0; } ul.lista li { padding:6px 0; border-bottom:1px solid var(--line); }
    table { width:100%; border-collapse:collapse; background:var(--card); border:1px solid var(--line); font-size:.95rem; }
    th, td { text-align:left; padding:8px 10px; border-bottom:1px solid var(--line); vertical-align:top; }
    .wrap { overflow-x:auto; } code { background:var(--card); border:1px solid var(--line); border-radius:4px; padding:0 4px; }
    #ayuda-q { width:100%; box-sizing:border-box; padding:10px 12px; font:inherit; color:var(--fg); background:var(--card); border:1px solid var(--line); border-radius:8px; }
    .contacto { margin-top:40px; padding:12px 14px; background:var(--card); border:1px solid var(--line); border-radius:8px; }
    [hidden] { display:none !important; }`;

const shell = (title, inner) => `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="robots" content="index,follow">
  <style>
    ${CSS}
  </style>
</head>
<body>
<main>
${inner}
</main>
</body>
</html>
`;

// El buscador. Sin eval ni innerHTML: solo alterna el atributo hidden de la lista que ya está en la página.
const SEARCH_JS = `(function () {
  function norm(s) { return String(s).normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().replace(/\\s+/g, ' ').trim(); }
  function searchArticles(index, query) {
    var q = norm(query);
    if (!q) return index.map(function (a) { return a.id; });
    var terms = q.split(' ');
    var inTitle = [], inText = [];
    index.forEach(function (a) {
      var title = norm(a.titulo);
      var inT = terms.every(function (t) { return title.indexOf(t) !== -1; });
      var inX = terms.every(function (t) { return title.indexOf(t) !== -1 || a.texto.indexOf(t) !== -1; });
      if (inT) inTitle.push(a.id); else if (inX) inText.push(a.id);
    });
    return inTitle.concat(inText);
  }
  globalThis.AyudaSearch = { searchArticles: searchArticles };
  if (typeof document === 'undefined') return;
  var input = document.getElementById('ayuda-q');
  if (!input) return;
  function apply(index) {
    input.hidden = false;
    input.addEventListener('input', function () {
      var ids = searchArticles(index, input.value), set = {};
      ids.forEach(function (id) { set[id] = true; });
      [].forEach.call(document.querySelectorAll('[data-article]'), function (li) { li.hidden = !set[li.getAttribute('data-article')]; });
      [].forEach.call(document.querySelectorAll('[data-section]'), function (s) { s.hidden = !s.querySelector('[data-article]:not([hidden])'); });
      var none = document.getElementById('ayuda-vacio');
      if (none) none.hidden = ids.length > 0;
    });
  }
  if (globalThis.AYUDA_INDEX) apply(globalThis.AYUDA_INDEX);
  else if (typeof fetch === 'function') fetch('./search-index.json').then(function (r) { return r.json(); }).then(apply).catch(function () {});
})();
`;

export function buildAyuda({ srcDir, outDir, audiences = null, sections = null, offline = false }) {
  const configPath = join(srcDir, '_config.json');
  if (!existsSync(configPath)) throw new Error(`Falta ${configPath} (soporte.email).`);
  const email = JSON.parse(readFileSync(configPath, 'utf8'))?.soporte?.email;
  if (!email) throw new Error(`${configPath}: falta soporte.email`);

  const problems = [];
  const all = [];
  for (const file of readdirSync(srcDir).filter((f) => f.endsWith('.md') && f !== 'README.md' && !f.startsWith('_')).sort()) {
    try {
      const parsed = parseArticle(readFileSync(join(srcDir, file), 'utf8'), file);
      const found = validateArticle(parsed, file);
      problems.push(...found);
      if (!found.length) all.push({ file, ...parsed });
    } catch (e) { problems.push(e.message); }
  }

  const chosen = all.filter((a) => (!audiences || audiences.includes(a.meta.audiencia)) && (!sections || sections.includes(Number(a.meta.seccion))));
  const ids = new Set(chosen.map((a) => a.meta.id));
  const allIds = new Set(all.map((a) => a.meta.id));
  const rendered = new Map();
  for (const a of chosen) {
    for (const m of a.body.matchAll(/\]\(\.\/([a-z0-9-]+)(?:#[\w-]+)?\)/g)) {
      if (!allIds.has(m[1])) problems.push(`${a.file}: enlace a un artículo que no existe: ${m[1]}`);
      else if (!ids.has(m[1])) problems.push(`${a.file}: enlace a ${m[1]}, que no se incluye en este paquete`);
    }
    try { rendered.set(a.meta.id, markdownToHtml(a.body)); } catch (e) { problems.push(`${a.file}: ${e.message}`); }
  }
  if (problems.length) throw new Error(`Centro de ayuda con problemas:\n${problems.join('\n')}`);

  mkdirSync(outDir, { recursive: true });
  const sorted = [...chosen].sort((x, y) => Number(x.meta.seccion) - Number(y.meta.seccion) || x.meta.titulo.localeCompare(y.meta.titulo, 'es'));

  for (const a of sorted) {
    const m = a.meta;
    const mailto = `mailto:${email}?subject=${encodeURIComponent(`Ayuda SmartWaste: ${m.titulo}`)}`;
    writeFileSync(join(outDir, `${m.id}.html`), shell(`${m.titulo} · Ayuda SmartWaste`, `  <p class="meta"><a href="./index.html">Volver al centro de ayuda</a></p>
  <h1>${escapeHtml(m.titulo)}</h1>
  <p class="meta">${escapeHtml(SECCIONES[Number(m.seccion)])} · Para: ${PARA[m.audiencia]} · ${m.lectura} min de lectura · App ${escapeHtml(m.version_app)} · Actualizado el ${escapeHtml(m.actualizado)}</p>
${rendered.get(m.id)}
  <div class="contacto"><strong>¿Sigues con el problema?</strong> Escríbenos a <a href="${escapeHtml(mailto)}">${escapeHtml(email)}</a>. No se adjunta ningún dato de tu cuenta: cuéntanos qué pasó con tus palabras.</div>`));
  }

  const bySection = new Map();
  for (const a of sorted) (bySection.get(a.meta.seccion) ?? bySection.set(a.meta.seccion, []).get(a.meta.seccion)).push(a);
  const list = [...bySection].map(([s, items]) => `  <section data-section="${s}">
    <h2>${s}. ${escapeHtml(SECCIONES[Number(s)])}</h2>
    <ul class="lista">
${items.map((a) => `      <li data-article="${a.meta.id}"><a href="./${a.meta.id}.html">${escapeHtml(a.meta.titulo)}</a> <span class="meta">· ${a.meta.lectura} min</span></li>`).join('\n')}
    </ul>
  </section>`).join('\n');
  writeFileSync(join(outDir, 'index.html'), shell('Centro de ayuda · SmartWaste', `  <h1>Centro de ayuda de SmartWaste</h1>
  <p class="meta">Guías paso a paso. El buscador funciona en tu navegador y no envía lo que escribes a ningún servidor.</p>
  <input id="ayuda-q" type="search" placeholder="Buscar en la ayuda" aria-label="Buscar en la ayuda" autocomplete="off" hidden>
  <p id="ayuda-vacio" hidden>No encontramos artículos con esa búsqueda. Prueba con otra palabra.</p>
${list}
  <script src="./ayuda.js"></script>`));

  const index = sorted.map((a) => ({ id: a.meta.id, titulo: a.meta.titulo, seccion: Number(a.meta.seccion), texto: searchNormalize(`${a.meta.titulo} ${a.body}`) }));
  writeFileSync(join(outDir, 'ayuda.js'), (offline ? `globalThis.AYUDA_INDEX = ${JSON.stringify(index)};\n` : '') + SEARCH_JS);
  if (!offline) writeFileSync(join(outDir, 'search-index.json'), JSON.stringify(index));

  // H5: el mapa pantalla→artículo solo lleva artículos que existen en este paquete (si no, el icono no aparece).
  const mapPath = join(srcDir, 'ayuda-map.json');
  if (!offline && existsSync(mapPath)) {
    let raw;
    try { raw = JSON.parse(readFileSync(mapPath, 'utf8')); } catch (e) { throw new Error(`${mapPath}: no es JSON válido (${e.message})`); }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`${mapPath}: debe ser un objeto pantalla → id de artículo`);
    writeFileSync(join(outDir, 'ayuda-map.json'), JSON.stringify(Object.fromEntries(Object.entries(raw).filter(([, id]) => ids.has(id)))));
  }

  return { articles: sorted.map((a) => a.meta.id) };
}
