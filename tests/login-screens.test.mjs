// SW-088: pantalla de acceso web del diseño Mando. HTML puro; sin registro.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderStaffLogin } from '../frontend/components/login-screens.js';

const html = renderStaffLogin({ demo: true, googleEnabled: true, errorMessage: 'Error <b>x</b>' });
assert.match(html, /Cada camión, cada ruta, en un solo mapa\./);
assert.match(html, /Gestión de residuos para tu ayuntamiento\./);
assert.doesNotMatch(html, /Laguna Salada/, 'el acceso no nombra un ayuntamiento específico (SW-135)');
assert.match(html, /<h1[^>]*>Bienvenido de nuevo<\/h1>/);
assert.match(html, /Entra para ver tus rutas y camiones\./);
assert.match(html, /data-staff-google[^>]*>[\s\S]*Continuar con Google/);
assert.match(html, /o con tu correo/);
assert.match(html, /<form id="authForm"/);
assert.match(html, /name="email"[^>]*type="email"|type="email"[^>]*name="email"/);
assert.match(html, /name="password"/);
assert.match(html, /data-staff-forgot>¿Olvidaste tu contraseña\?</);
assert.match(html, /<button type="submit"[^>]*>Entrar<\/button>/);
assert.match(html, /Con Google no guardamos tu contraseña\. Solo recibimos tu nombre y tu correo\./);
assert.match(html, /Si ya eres parte de un ayuntamiento, pídele a tu administrador que te cree la cuenta\./);
assert.match(html, /¿Tu ayuntamiento aún no usa SmartWaste\?[\s\S]*<a href="\/solicitar-acceso"[^>]*>Solicitar acceso<\/a>/);
assert.match(html, /Datos demo · no producción/);
assert.doesNotMatch(html, /skipToPublic|Portal ciudadano/, 'el portal ciudadano ya no cuelga del acceso del personal (SW-135)');
assert.ok(html.includes('Error &lt;b&gt;x&lt;/b&gt;') && !html.includes('<b>x</b>'), 'escapa el error');
assert.match(html, /id="authError"[^>]*role="alert"/);
assert.doesNotMatch(html, /Crear cuenta|Regístrate|Registrarte/i, 'no hay registro (D1, opción A)');

const noGoogle = renderStaffLogin({ googleEnabled: false });
assert.doesNotMatch(noGoogle, /data-staff-google/);
assert.doesNotMatch(noGoogle, /o con tu correo/);
assert.doesNotMatch(noGoogle, /Con Google no guardamos/);
const real = renderStaffLogin({ demo: false, googleEnabled: true });
assert.doesNotMatch(real, /Datos demo/);
assert.doesNotMatch(real, /Datos de ejemplo/i, 'en despliegue real no se dice "datos de ejemplo"');

const src = readFileSync(new URL('../frontend/auth-gate.js', import.meta.url), 'utf8');
assert.ok(!/signUp\(/.test(src), 'ningún camino crea cuentas');
assert.match(src, /renderStaffLogin\(/);
assert.match(src, /data-staff-google/);
assert.match(src, /data-staff-forgot/);
assert.match(src, /googleLogin/);
assert.ok(!/persistSession: false/.test(src), 'la sesión del personal se guarda');
console.log('login-screens ok');

// SW-136: carrusel de funciones en el acceso.
const { LOGIN_SLIDES, nextSlideIndex, initLoginCarousel } = await import('../frontend/components/login-screens.js');
assert.ok(LOGIN_SLIDES.length >= 5, 'varias funciones en el carrusel');
assert.equal((html.match(/data-login-slide="/g) ?? []).length, LOGIN_SLIDES.length);
assert.equal((html.match(/data-login-go="/g) ?? []).length, LOGIN_SLIDES.length, 'un punto por diapositiva');
assert.equal((html.match(/<figure[^>]*data-active/g) ?? []).length, 1, 'solo una diapositiva activa al inicio');
assert.match(html, /aria-roledescription="carrusel"/);
for (const sl of LOGIN_SLIDES) assert.ok(!/laguna salada/i.test(sl.title + sl.text), 'ninguna diapositiva nombra un ayuntamiento');
assert.equal(nextSlideIndex(0, 6), 1); assert.equal(nextSlideIndex(5, 6), 0); assert.equal(nextSlideIndex(0, 6, -1), 5);
const css = readFileSync(new URL('../frontend/styles/login.css', import.meta.url), 'utf8');
assert.doesNotMatch(css.slice(css.indexOf('SW-136')), /#[0-9a-f]{3,8}\b/i, 'el carrusel usa solo tokens de color');
assert.match(css, /prefers-reduced-motion: reduce/);
assert.match(readFileSync(new URL('../frontend/auth-gate.js', import.meta.url), 'utf8'), /initLoginCarousel\(overlay/);

// Comportamiento del carrusel con un DOM mínimo (sin navegador).
function fakeEl(attrs = {}) { const a = { ...attrs }; return { setAttribute: (k, v) => { a[k] = v; }, removeAttribute: (k) => { delete a[k]; }, hasAttribute: (k) => k in a, addEventListener() {}, attrs: a }; }
const slideEls = [fakeEl({ 'data-active': '' }), fakeEl(), fakeEl()]; const dotEls = [fakeEl(), fakeEl(), fakeEl()];
const root = { isConnected: true, querySelectorAll: (q) => (q.includes('slide') ? slideEls : dotEls), querySelector: () => fakeEl() };
let tick; let cleared = 0;
const handle = initLoginCarousel(root, { setIntervalFn: (fn) => { tick = fn; return 7; }, clearIntervalFn: () => { cleared += 1; } });
tick(); assert.ok('data-active' in slideEls[1].attrs && !('data-active' in slideEls[0].attrs), 'avanza solo');
handle.go(0); assert.ok('data-active' in slideEls[0].attrs);
root.isConnected = false; tick(); assert.equal(cleared, 1, 'se apaga cuando el acceso ya no está en pantalla');
let started = false;
initLoginCarousel({ isConnected: true, querySelectorAll: (q) => (q.includes('slide') ? slideEls : dotEls), querySelector: () => fakeEl() }, { reducedMotion: true, setIntervalFn: () => { started = true; } });
assert.equal(started, false, 'con reducir movimiento no avanza solo');

// SW-136: las rutas del carrusel siguen las calles (cada tramo va por una sola calle, sin cruzar manzanas).
const { LOGIN_GRID, LOGIN_ROUTE_POINTS } = await import('../frontend/components/login-screens.js');
const distToLine = ([x, y], [[x1, y1], [x2, y2]]) => Math.abs((x2 - x1) * (y1 - y) - (x1 - x) * (y2 - y1)) / Math.hypot(x2 - x1, y2 - y1);
const streets = [...LOGIN_GRID.horizontal, ...LOGIN_GRID.vertical];
for (const [name, pts] of Object.entries(LOGIN_ROUTE_POINTS)) {
  assert.ok(pts.length >= 2, `${name}: la ruta tiene tramos`);
  for (let i = 1; i < pts.length; i += 1) {
    const onSame = streets.some((st) => distToLine(pts[i - 1], st) < 0.75 && distToLine(pts[i], st) < 0.75);
    assert.ok(onSame, `${name}: el tramo ${i} (${pts[i - 1]} → ${pts[i]}) no va por una calle`);
  }
}
const svgRoutes = [...html.matchAll(/<polyline class="sw-login__route[^"]*" points="([^"]+)"/g)].map((m) => m[1]);
assert.ok(svgRoutes.length >= 4, 'las rutas dibujadas salen de los puntos sobre calles');
