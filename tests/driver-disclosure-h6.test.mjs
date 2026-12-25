// H6: el aviso al conductor se muestra antes del permiso de ubicación, se recuerda por versión y no usa el servidor.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLocationDisclosure, DISCLOSURE_VERSION, DISCLOSURE_KEY } from '../shared/driver-disclosure.js';
import { renderDriverDisclosure } from '../frontend/components/driver-screens.js';

const mem = (init = {}) => { const d = { ...init }; return { getItem: (k) => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); }, d }; };

let st = mem(); let dis = createLocationDisclosure({ storage: st, privacyUrl: 'https://x/p' });
assert.equal(dis.isAccepted(), false); dis.accept();
assert.equal(st.d[DISCLOSURE_KEY], DISCLOSURE_VERSION); assert.equal(dis.isAccepted(), true); assert.equal(dis.privacyUrl, 'https://x/p');
// Quien aceptó la versión anterior (texto corto, clave v1) lo vuelve a ver una vez.
assert.equal(createLocationDisclosure({ storage: mem({ 'smartwaste.driver-location-disclosure.v1': 'accepted' }) }).isAccepted(), false);
// Si el aviso cambia de versión, se vuelve a pedir.
assert.equal(createLocationDisclosure({ storage: mem({ [DISCLOSURE_KEY]: 'aviso-conductor-0.0' }) }).isAccepted(), false);
// Sin almacenamiento o con almacenamiento que falla: pregunta siempre y no revienta.
assert.equal(createLocationDisclosure({}).isAccepted(), false); createLocationDisclosure({}).accept();
const broken = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
assert.equal(createLocationDisclosure({ storage: broken }).isAccepted(), false); createLocationDisclosure({ storage: broken }).accept();

// La versión del código sigue a la del documento legal.
const doc = readFileSync('docs/legal/aviso-conductor.md', 'utf8');
assert.equal(DISCLOSURE_VERSION, `aviso-conductor-${doc.match(/^version: (.+)$/m)[1].trim()}`, 'sube DISCLOSURE_VERSION cuando cambie la versión del aviso');

// La pantalla cubre lo que dice el aviso: qué se registra, quién lo ve, derechos, cuándo empieza y termina.
const html = renderDriverDisclosure({ privacyUrl: 'https://x/p' });
for (const frag of ['Qué se registra', 'batería', 'Quién lo ve', 'nunca tu nombre', 'Tus derechos', 'ver tus datos, corregirlos o cancelarlos', 'solo durante una ruta que tú inicies', 'SmartWaste está registrando tu recorrido', 'data-driver-disclosure-accept', 'data-driver-disclosure-decline', 'https://x/p']) assert.ok(html.includes(frag), frag);
assert.ok(!/POR DEFINIR/.test(html), 'la app no muestra marcadores pendientes');
// Sin servidor: la divulgación no llama a la red.
assert.ok(!/fetch|supabase/i.test(readFileSync('shared/driver-disclosure.js', 'utf8')));
// app.js usa el módulo y ya no escribe la clave v1.
const app = readFileSync('frontend/app.js', 'utf8');
assert.match(app, /createDriverDisclosure\(\{ storage/); assert.ok(!app.includes('driver-location-disclosure.v1'));
console.log('driver-disclosure-h6 ok');
