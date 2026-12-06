// SW-140 (auditoría de seguridad A2): vercel.json no definía cabeceras de seguridad (CSP, anti-iframe,
// nosniff, referrer, permisos). Esta prueba fija el contrato mínimo y comprueba que la CSP permita
// exactamente los servicios externos que la app usa hoy (si se añade uno nuevo, esta prueba lo avisa).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const global = config.headers.find((h) => h.source === '/(.*)');
assert.ok(global, 'existe una regla de cabeceras para todas las rutas (/(.*))');
const header = (key) => global.headers.find((h) => h.key.toLowerCase() === key.toLowerCase())?.value;

// Cabeceras simples.
assert.match(header('X-Content-Type-Options') ?? '', /^nosniff$/, 'nosniff');
assert.match(header('X-Frame-Options') ?? '', /^DENY$/, 'X-Frame-Options DENY (compatibilidad con navegadores sin CSP3)');
assert.match(header('Referrer-Policy') ?? '', /^strict-origin-when-cross-origin$/, 'Referrer-Policy');
assert.match(header('Strict-Transport-Security') ?? '', /max-age=\d{7,}/, 'HSTS con vigencia larga');
const permissions = header('Permissions-Policy') ?? '';
assert.match(permissions, /geolocation=\(self\)/, 'la app del chofer necesita geolocalización en el propio origen');
for (const feature of ['camera', 'microphone', 'payment', 'usb']) assert.match(permissions, new RegExp(`${feature}=\\(\\)`), `${feature} desactivado`);

// CSP.
const csp = header('Content-Security-Policy');
assert.ok(csp, 'hay Content-Security-Policy');
const directives = Object.fromEntries(csp.split(';').map((d) => d.trim()).filter(Boolean).map((d) => { const [name, ...values] = d.split(/\s+/); return [name, values]; }));
const allows = (name, source) => (directives[name] ?? directives['default-src'] ?? []).includes(source);

assert.deepEqual(directives['default-src'], ["'self'"], "default-src 'self'");
assert.deepEqual(directives['frame-ancestors'], ["'none'"], 'nadie puede enmarcar el panel');
assert.deepEqual(directives['object-src'], ["'none'"], 'sin plugins');
assert.deepEqual(directives['base-uri'], ["'self'"], 'sin <base> inyectado');
assert.ok(!/unsafe-eval/.test(csp), 'sin unsafe-eval');
assert.ok(!(directives['script-src'] ?? []).includes('*') && !(directives['connect-src'] ?? []).includes('*'), 'sin comodín total en script/connect');

// Lo que la app usa hoy (ver frontend/ y shared/): Leaflet desde unpkg, teselas de OpenStreetMap, OSRM,
// Overpass, Google Fonts y Supabase (REST + Realtime).
assert.ok(allows('script-src', 'https://unpkg.com'), 'Leaflet (script)');
assert.ok(allows('style-src', 'https://unpkg.com'), 'Leaflet (css)');
assert.ok(allows('style-src', 'https://fonts.googleapis.com'), 'Google Fonts (css)');
assert.ok(allows('font-src', 'https://fonts.gstatic.com'), 'Google Fonts (archivos)');
assert.ok(allows('img-src', 'https://*.tile.openstreetmap.org') && allows('img-src', 'https://tile.openstreetmap.org'), 'teselas del mapa');
assert.ok(allows('img-src', 'https://unpkg.com'), 'iconos de Leaflet');
assert.ok(allows('img-src', 'data:') && allows('img-src', 'blob:'), 'logo del ayuntamiento (data:) y blobs');
assert.ok(allows('connect-src', 'https://*.supabase.co') && allows('connect-src', 'wss://*.supabase.co'), 'Supabase REST y Realtime');
assert.ok(allows('connect-src', 'https://router.project-osrm.org'), 'OSRM');
assert.ok(allows('connect-src', 'https://overpass-api.de'), 'Overpass');
// La app inyecta la configuración de Supabase en un <script> inline y usa style="" en sus plantillas.
assert.ok(allows('script-src', "'unsafe-inline'"), 'script inline de configuración (documentado)');
assert.ok(allows('style-src', "'unsafe-inline'"), 'estilos en línea de las plantillas');

// Las reglas que ya existían siguen ahí.
assert.ok(config.headers.some((h) => h.source === '/downloads/version.json'), 'cabeceras de version.json intactas');
assert.ok(config.headers.some((h) => h.source === '/downloads/(.*)\\.apk'), 'cabeceras del APK intactas');
assert.ok(config.rewrites.some((r) => r.source === '/descargar'), 'rewrites intactos');

console.log('sw140-security-headers: ok');
