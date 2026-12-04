// SW-137: enviar a un chofer el enlace para descargar la app del conductor (WhatsApp o copiar), desde Flota y desde el arranque guiado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { driverAppLink, driverInviteMessage, whatsappInviteUrl } from '../shared/driver-app-invite.js';
import { renderDriversTable } from '../frontend/components/fleet-screens.js';
import { renderOnboardingWizard } from '../frontend/components/onboarding-wizard-screen.js';
import { ONBOARDING_STEPS } from '../shared/onboarding-wizard.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('el enlace apunta a /descargar del sitio actual, sin barras dobles', () => {
  assert.equal(driverAppLink('https://smartwaste.example.do'), 'https://smartwaste.example.do/descargar');
  assert.equal(driverAppLink('https://smartwaste.example.do/'), 'https://smartwaste.example.do/descargar');
  assert.equal(driverAppLink(''), '/descargar');
});

test('el mensaje saluda por nombre, trae el enlace y el correo de acceso, y nunca una contraseña', () => {
  const msg = driverInviteMessage({ name: 'Juan Pérez', email: 'juan@x.do', link: 'https://s.do/descargar' });
  assert.match(msg, /Juan/); assert.match(msg, /https:\/\/s\.do\/descargar/); assert.match(msg, /juan@x\.do/);
  assert.doesNotMatch(msg, /contraseña temporal|password/i);
  const sinCorreo = driverInviteMessage({ name: 'Ana', email: '', link: 'https://s.do/descargar' });
  assert.doesNotMatch(sinCorreo, /@/); assert.match(sinCorreo, /https:\/\/s\.do\/descargar/);
  assert.doesNotMatch(driverInviteMessage({ name: '', email: '', link: 'https://s.do/descargar' }), /undefined|null/);
});

test('WhatsApp: teléfono dominicano de 10 dígitos lleva 1 delante; sin teléfono deja elegir contacto; el texto va codificado', () => {
  const msg = 'Hola & bienvenido';
  assert.equal(whatsappInviteUrl('809-555-0100', msg), `https://wa.me/18095550100?text=${encodeURIComponent(msg)}`);
  assert.equal(whatsappInviteUrl('+1 (829) 555 0100', msg), `https://wa.me/18295550100?text=${encodeURIComponent(msg)}`);
  assert.equal(whatsappInviteUrl('', msg), `https://wa.me/?text=${encodeURIComponent(msg)}`);
  assert.equal(whatsappInviteUrl('abc', msg), `https://wa.me/?text=${encodeURIComponent(msg)}`, 'un teléfono sin dígitos suficientes no se usa');
});

test('el arranque guiado ofrece enviar la app al chofer recién registrado', () => {
  const html = renderOnboardingWizard({ steps: ONBOARDING_STEPS, step: 'ruta', values: { driverName: 'Juan Pérez' } });
  assert.match(html, /data-driver-share="whatsapp"/); assert.match(html, /data-driver-share="copy"/); assert.match(html, /Juan Pérez/);
  const sin = renderOnboardingWizard({ steps: ONBOARDING_STEPS, step: 'ruta', values: {} });
  assert.doesNotMatch(sin, /data-driver-share/, 'sin chofer no hay botones de envío');
});

test('la tabla real de Conductores muestra "Enviar app" por chofer, con su id para resolver al destinatario (Codex P2)', () => {
  const html = renderDriversTable({ rows: [{ id: 'drv-1', name: 'Juan Pérez', phone: '809-555-0100', email: 'juan@x.do', unit: 'C-01', hasAccess: true, accessLabel: 'Con acceso' }] });
  assert.match(html, /data-fleet-driver-share="whatsapp"[^>]*data-driver-id="drv-1"|data-driver-id="drv-1"[^>]*data-fleet-driver-share="whatsapp"/);
  assert.match(html, /data-fleet-driver-share="copy"[^>]*data-driver-id="drv-1"|data-driver-id="drv-1"[^>]*data-fleet-driver-share="copy"/);
  assert.match(html, /<th[^>]*>Enviar app<\/th>/);
  const inyeccion = renderDriversTable({ rows: [{ id: '"><script>', name: 'x', phone: '', email: '', unit: '', hasAccess: false, accessLabel: 'Sin acceso' }] });
  assert.doesNotMatch(inyeccion, /<script>/, 'el id se escapa');
});

test('los clics de enviar app se conectan en la app', () => {
  const app = read('frontend/app.js');
  assert.match(app, /shared\/driver-app-invite\.js/);
  assert.match(app, /closest\('\[data-fleet-driver-share\], \[data-driver-share\]'\)/);
  assert.match(app, /drivers\.find\(\(d\) => d\.id === driverShareButton\.dataset\.driverId\)/);
});
