// SW-150 (H3): genera supabase/functions/accept-legal-documents/legal-bundle.js (manifiesto + plantillas normalizadas).
// Uso: node scripts/build-legal-bundle.mjs --write | --check. Correrlo después de node scripts/legal-docs.mjs --write.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { normalizeLegalText } from '../shared/legal-render.js';
import { REQUIRED_DOCUMENTS } from '../shared/legal-acceptance.js';

const ROOT = new URL('../', import.meta.url);
const OUT = fileURLToPath(new URL('supabase/functions/accept-legal-documents/legal-bundle.js', ROOT));

export function buildBundleSource() {
  const manifest = JSON.parse(readFileSync(fileURLToPath(new URL('docs/legal/manifest.json', ROOT)), 'utf8'));
  const templates = {};
  for (const id of REQUIRED_DOCUMENTS) {
    const doc = manifest.documents.find((d) => d.id === id);
    if (!doc) throw new Error(`falta ${id} en el manifiesto`);
    templates[id] = normalizeLegalText(readFileSync(fileURLToPath(new URL(`docs/legal/${doc.archivo}`, ROOT)), 'utf8'));
  }
  return `// GENERADO por scripts/build-legal-bundle.mjs: no editar a mano.\nexport const manifest = ${JSON.stringify(manifest, null, 2)};\nexport const templates = ${JSON.stringify(templates, null, 2)};\n`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const source = buildBundleSource();
  if (process.argv.includes('--write')) { writeFileSync(OUT, source); console.log('legal-bundle.js generado'); }
  else if (process.argv.includes('--check')) {
    let current = ''; try { current = readFileSync(OUT, 'utf8'); } catch { /* falta */ }
    if (current !== source) { console.error('legal-bundle.js desactualizado: node scripts/build-legal-bundle.mjs --write'); process.exitCode = 1; } else console.log('legal-bundle.js al día');
  } else console.log('uso: --write | --check');
}
