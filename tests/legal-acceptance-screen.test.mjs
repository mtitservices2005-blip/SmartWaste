// H3 / Tarea 4: la pantalla de aceptación (HTML puro; todo texto dinámico escapado).
import assert from 'node:assert/strict';
import { renderLegalAcceptance } from '../frontend/components/legal-acceptance-screen.js';
import { DECLARACION } from '../shared/legal-acceptance.js';

const documents = [
  { id: 'acuerdo-tratamiento-datos', titulo: 'Acuerdo de <b>tratamiento</b> de datos', version: '0.1', text: 'Texto uno <script>alert(1)</script>\n\nSegundo párrafo.' },
  { id: 'terminos-uso', titulo: 'Términos de uso', version: '0.1', text: 'Texto dos.' }
];
const base = { declaracion: DECLARACION, documents, canSubmit: false, busy: false, errorMessage: '', missing: [], data: {}, reauth: 'password', signer: { nombre: '', cargo: '' } };

let html = renderLegalAcceptance(base);
assert.match(html, /Acuerdo de &lt;b&gt;tratamiento&lt;\/b&gt; de datos/, 'título escapado');
assert.ok(!html.includes('<script>alert(1)</script>') && html.includes('&lt;script&gt;'), 'texto del documento escapado');
assert.match(html, /data-legal-doc="acuerdo-tratamiento-datos"/); assert.match(html, /data-legal-doc="terminos-uso"/);
assert.ok(html.includes(DECLARACION), 'declaración exacta');
assert.match(html, /data-legal-declaration/); assert.match(html, /name="nombre"/); assert.match(html, /name="cargo"/);
assert.match(html, /<button[^>]*data-legal-submit[^>]*disabled[^>]*>\s*Aceptar y continuar/, 'deshabilitado hasta poder enviar');
assert.match(html, /name="password"/, 'pide la contraseña para confirmar identidad');

html = renderLegalAcceptance({ ...base, canSubmit: true });
assert.ok(!/data-legal-submit[^>]*disabled/.test(html), 'habilitado');
html = renderLegalAcceptance({ ...base, canSubmit: true, busy: true });
assert.match(html, /data-legal-submit[^>]*disabled/); assert.match(html, /aria-busy="true"/);

html = renderLegalAcceptance({ ...base, errorMessage: 'Falló <i>algo</i>' });
assert.match(html, /role="alert"[^>]*>Falló &lt;i&gt;algo&lt;\/i&gt;/);

html = renderLegalAcceptance({ ...base, signer: { nombre: 'Ana "<b>"', cargo: 'Alcaldesa' } });
assert.match(html, /value="Ana &quot;&lt;b&gt;&quot;"/, 'lo escrito se conserva y se escapa');

html = renderLegalAcceptance({ ...base, reauth: 'google' });
assert.ok(!/name="password"/.test(html)); assert.match(html, /data-legal-google/);

// Datos del ayuntamiento incompletos: se piden aquí (si no, el administrador nunca podría llegar a Configuración).
html = renderLegalAcceptance({ ...base, missing: ['representante_nombre', 'domicilio'], data: { nombre_oficial: 'Laguna Salada', domicilio: '', representante_nombre: '', representante_cargo: '', contacto_responsable: '' } });
for (const f of ['nombre_oficial', 'domicilio', 'representante_nombre', 'representante_cargo', 'contacto_responsable']) assert.match(html, new RegExp(`data-legal-field="${f}"`), f);
assert.match(html, /data-legal-save/); assert.ok(!html.includes('data-legal-submit'), 'sin datos no se puede aceptar');
assert.ok(!html.includes('data-legal-doc='), 'los documentos no se muestran con marcadores sin llenar');
console.log('legal-acceptance-screen ok');
