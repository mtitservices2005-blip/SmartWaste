// SW-040: build step for static hosting (Vercel and similar) — copies frontend/ into dist/ and
// injects SMARTWASTE_SUPABASE_CONFIG from environment variables (set in the hosting provider's
// dashboard, never committed to git — the anon key is meant to be public per CLAUDE.md rule 8, but
// which specific project a deployment points at shouldn't live in source control either).
//
// Reuses the exact same <!-- SMARTWASTE_SUPABASE_CONFIG:START/END --> marker convention already
// established by scripts/seed-local.mjs and scripts/seed-empty-municipality.mjs, so all three
// injection points stay consistent and none of them fight over the same block.
//
// SUPABASE_URL/SUPABASE_ANON_KEY are optional on purpose: if they're not set (e.g. a preview
// deploy without secrets configured), this still produces a working dist/ — just demo-only, same
// as opening frontend/index.html locally with no config (rule 5, never break the demo). Only warns
// loudly, never fails the build, so a misconfigured env doesn't take down a deploy that was only
// ever meant to show the demo.
import { readFileSync, writeFileSync, mkdirSync, cpSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { buildAyuda } from './build-ayuda.mjs';
import { REQUIRED_DOCUMENTS } from '../shared/legal-acceptance.js';

const FRONTEND_DIR = fileURLToPath(new URL('../frontend', import.meta.url));
const SHARED_DIR = fileURLToPath(new URL('../shared', import.meta.url));
const DIST_DIR = fileURLToPath(new URL('../dist', import.meta.url));
const DIST_SHARED_DIR = fileURLToPath(new URL('../dist/shared', import.meta.url));
const INDEX_HTML_PATH = fileURLToPath(new URL('../dist/index.html', import.meta.url));
const EN_VIVO_HTML_PATH = fileURLToPath(new URL('../dist/en-vivo.html', import.meta.url));
const SOLICITAR_ACCESO_HTML_PATH = fileURLToPath(new URL('../dist/solicitar-acceso.html', import.meta.url));
const REGISTRO_HTML_PATH = fileURLToPath(new URL('../dist/registro.html', import.meta.url));
const CONFIG_START = '<!-- SMARTWASTE_SUPABASE_CONFIG:START (generado por scripts/build-frontend-config.mjs) -->';
const CONFIG_END = '<!-- SMARTWASTE_SUPABASE_CONFIG:END -->';

function stripPreviousConfigBlock(html) {
  const startIndex = html.indexOf('<!-- SMARTWASTE_SUPABASE_CONFIG:START');
  if (startIndex === -1) return html;
  const endIndex = html.indexOf(CONFIG_END, startIndex);
  if (endIndex === -1) return html;
  const afterEnd = endIndex + CONFIG_END.length;
  return html.slice(0, startIndex) + html.slice(afterEnd).replace(/^\n/, '');
}

function writeSupabaseConfigIntoIndexHtml({ url, anonKey, municipality_id, hideDemo, googleLogin, legalAcceptance }, htmlPath = INDEX_HTML_PATH, scriptSrc = './app.js') {
  const html = readFileSync(htmlPath, 'utf8');
  const configBlock = `${CONFIG_START}
  <script>
    window.SMARTWASTE_SUPABASE_CONFIG = ${JSON.stringify({ url, anonKey, municipality_id: municipality_id || null, hideDemo: Boolean(hideDemo), ...(googleLogin ? { googleLogin: true } : {}) })};${legalAcceptance ? '\n    window.SMARTWASTE_LEGAL_ACCEPTANCE = true;' : ''}
  </script>
  ${CONFIG_END}
`;
  const withoutOldBlock = stripPreviousConfigBlock(html);
  const tag = `<script type="module" src="${scriptSrc}">`;
  const updated = withoutOldBlock.includes(tag)
    ? withoutOldBlock.replace(tag, `${configBlock}  ${tag}`)
    : withoutOldBlock;
  writeFileSync(htmlPath, updated);
}

mkdirSync(DIST_DIR, { recursive: true });
cpSync(FRONTEND_DIR, DIST_DIR, { recursive: true });

// frontend/app.js and frontend/auth-gate.js import from '../shared/...' — that only resolves
// locally because frontend/ and shared/ are siblings in the repo. Vercel's outputDirectory is
// dist/ alone, so without this, the very first static import (shared/demo-data.js) 404s in the
// browser and the whole module fails to evaluate — no error banner, just a page where nothing
// past the static <header> ever renders (no login overlay, no buttons wired up). Copy shared/ in
// as dist/shared/ and rewrite the copied frontend files' import specifiers to match.
cpSync(SHARED_DIR, DIST_SHARED_DIR, { recursive: true });

// SW-108: APK y version.json para la descarga directa (/descargar). Viven en downloads/ (raíz del repo) y no en
// frontend/ para que el paquete móvil, que copia frontend/ entero, no se incruste a sí mismo.
const DOWNLOADS_DIR = fileURLToPath(new URL('../downloads', import.meta.url));
if (existsSync(DOWNLOADS_DIR)) cpSync(DOWNLOADS_DIR, join(DIST_DIR, 'downloads'), { recursive: true });

// H4: centro de ayuda (/ayuda). Se genera desde docs/ayuda/*.md; si el directorio no existe (checkout viejo) se omite.
const AYUDA_SRC = fileURLToPath(new URL('../docs/ayuda', import.meta.url));
if (existsSync(join(AYUDA_SRC, '_config.json'))) buildAyuda({ srcDir: AYUDA_SRC, outDir: join(DIST_DIR, 'ayuda') });
else console.warn('docs/ayuda no existe: dist/ queda sin centro de ayuda.');

// SW-150 (H3): los textos legales (plantillas + manifest) se publican en /legal/ para la pantalla de aceptación.
// El manifest fija la huella de cada plantilla: lo que se muestra es exactamente lo que se registra.
const LEGAL_DIR = fileURLToPath(new URL('../docs/legal', import.meta.url));
if (existsSync(LEGAL_DIR)) {
  // Solo con la bandera encendida y solo lo que la pantalla necesita (nada de procedimientos internos ni borradores ajenos).
  if (process.env.SMARTWASTE_LEGAL_ACCEPTANCE === 'true') {
    mkdirSync(join(DIST_DIR, 'legal'), { recursive: true });
    const legalManifest = JSON.parse(readFileSync(join(LEGAL_DIR, 'manifest.json'), 'utf8'));
    writeFileSync(join(DIST_DIR, 'legal', 'manifest.json'), readFileSync(join(LEGAL_DIR, 'manifest.json')));
    for (const id of REQUIRED_DOCUMENTS) {
      const archivo = legalManifest.documents.find((d) => d.id === id)?.archivo;
      if (archivo) writeFileSync(join(DIST_DIR, 'legal', archivo), readFileSync(join(LEGAL_DIR, archivo)));
    }
  }
}
for (const file of readdirSync(DIST_DIR)) {
  if (!file.endsWith('.js')) continue;
  const filePath = join(DIST_DIR, file);
  const contents = readFileSync(filePath, 'utf8');
  const rewritten = contents.replaceAll('../shared/', './shared/');
  if (rewritten !== contents) writeFileSync(filePath, rewritten);
}

const url = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;

// SW-070 (CA3): strict mode for real staging/production builds. Activation:
//   - VERCEL_ENV === 'production'   → always strict (a production deploy must never ship a
//     silent demo-only dist/ because a variable was forgotten); or
//   - SUPABASE_BUILD_STRICT === 'true' → explicit opt-in for staging builds and manual runs.
// Previews (VERCEL_ENV='preview') and local/demo runs stay lenient unless the flag is set, so the
// demo path keeps behaving exactly as before (CLAUDE.md rule 5).
const strictBuild = process.env.VERCEL_ENV === 'production' || process.env.SUPABASE_BUILD_STRICT === 'true';
if (!url || !anonKey) {
  if (strictBuild) {
    const missing = [];
    if (!url) missing.push('SUPABASE_URL');
    if (!anonKey) missing.push('SUPABASE_ANON_KEY');
    console.error(`\n❌ Build estricto (staging/producción): falta ${missing.join(' y ')}. Defínalas en el entorno de Vercel antes de compilar, o quite SUPABASE_BUILD_STRICT=true (y no use VERCEL_ENV=production) para producir un dist/ en modo demo. No se escribió la config de Supabase en dist/index.html.\n`);
    process.exitCode = 1;
  } else {
    console.warn('\n⚠️  SUPABASE_URL/SUPABASE_ANON_KEY no configuradas — dist/ queda en modo demo puro (sin backend real). Configúrelas en las variables de entorno del hosting si esta build es para staging real.\n');
  }
} else {
  // SW-044: opt-in, deployment-level — hides the bundled demo trucks/routes/drivers/incidents
  // permanently on this deployment (frontend/app.js), even once a municipality has real data of
  // its own. Absent/false changes nothing (rule 5 — every deployment without this set keeps
  // showing the demo exactly as before).
  const hideDemo = process.env.SUPABASE_HIDE_DEMO === 'true';
  // SW-088b: opt-in, deployment-level — muestra el botón "Continuar con Google" del acceso del personal.
  // Solo el valor exacto 'true' lo enciende; el proveedor Google debe estar activo también en Supabase.
  const googleLogin = process.env.SUPABASE_GOOGLE_LOGIN === 'true';
  const injected = { url, anonKey, municipality_id: process.env.SUPABASE_MUNICIPALITY_ID, hideDemo, googleLogin, legalAcceptance: process.env.SMARTWASTE_LEGAL_ACCEPTANCE === 'true' };
  writeSupabaseConfigIntoIndexHtml(injected);
  // SW-097: la página pública /en-vivo necesita la misma config (solo usa url y anonKey).
  writeSupabaseConfigIntoIndexHtml(injected, EN_VIVO_HTML_PATH, './en-vivo.js');
  // SW-122: las páginas públicas del registro autónomo (/solicitar-acceso y /registro) solo usan url y anonKey.
  writeSupabaseConfigIntoIndexHtml(injected, SOLICITAR_ACCESO_HTML_PATH, './solicitar-acceso.js');
  writeSupabaseConfigIntoIndexHtml(injected, REGISTRO_HTML_PATH, './registro.js');
  console.log(`\ndist/index.html generado con SMARTWASTE_SUPABASE_CONFIG apuntando a ${url}${process.env.SUPABASE_MUNICIPALITY_ID ? ` (municipality_id: ${process.env.SUPABASE_MUNICIPALITY_ID})` : ' (sin municipality_id — el portal ciudadano seguirá en modo demo)'}${hideDemo ? ' · datos demo ocultos (SUPABASE_HIDE_DEMO=true)' : ''}${googleLogin ? ' · acceso con Google del personal activo (SUPABASE_GOOGLE_LOGIN=true)' : ''}.\n`);
}
