// H4: el centro de ayuda se publica en Vercel y se empaqueta (solo conductor, sin internet) en el APK.
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildAyuda } from '../scripts/build-ayuda.mjs';
import { parseArticle } from '../scripts/ayuda-lib.mjs';

const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));
assert.ok(vercel.redirects?.some((r) => r.source === '/ayuda' && r.destination === '/ayuda/'), 'redirect /ayuda → /ayuda/ (los enlaces relativos lo necesitan)');
assert.ok(vercel.rewrites.some((r) => r.source === '/ayuda/:slug' && r.destination === '/ayuda/:slug.html'), 'rewrite /ayuda/:slug');

const web = readFileSync('scripts/build-frontend-config.mjs', 'utf8');
assert.match(web, /from '\.\/build-ayuda\.mjs'/);
assert.match(web, /buildAyuda\(\{[^}]*outDir: join\(DIST_DIR, 'ayuda'\)/s);

const mobile = readFileSync('mobile/scripts/build-web.mjs', 'utf8');
assert.match(mobile, /from '\.\.\/\.\.\/scripts\/build-ayuda\.mjs'/);
assert.match(mobile, /offline: true/);
assert.match(mobile, /sections: \[6\]/);
assert.match(mobile, /audiences: \['conductor', 'todos'\]/);

// Paquete del APK con el contenido real: solo sección 6, nada de enlaces fuera del paquete
const out = mkdtempSync(join(tmpdir(), 'ayuda-apk-'));
const { articles } = buildAyuda({ srcDir: 'docs/ayuda', outDir: out, audiences: ['conductor', 'todos'], sections: [6], offline: true });
const sec6 = readdirSync('docs/ayuda').filter((f) => f.endsWith('.md') && f !== 'README.md' && !f.startsWith('_'))
  .map((f) => parseArticle(readFileSync(join('docs/ayuda', f), 'utf8'), f).meta)
  .filter((m) => m.seccion === '6' && ['conductor', 'todos'].includes(m.audiencia)).map((m) => m.id).sort();
assert.deepEqual([...articles].sort(), sec6);
for (const f of readdirSync(out).filter((n) => n.endsWith('.html'))) {
  for (const m of readFileSync(join(out, f), 'utf8').matchAll(/(?:href|src)="([^"]*)"/g)) {
    assert.ok(!/^(https?:|\/)/i.test(m[1]), `${f}: ${m[1]} no es relativo`);
  }
}
// Todo el contenido real compila (sin filtros)
buildAyuda({ srcDir: 'docs/ayuda', outDir: mkdtempSync(join(tmpdir(), 'ayuda-web-')) });

console.log('ayuda-wiring ok');
