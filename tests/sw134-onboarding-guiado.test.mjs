// SW-134: arranque guiado del ayuntamiento nuevo. Sin lenguaje técnico, campos con nombre visible y con los datos que
// la lista "Primeros pasos" pedía después (datos del ayuntamiento, costos, rendimiento del camión).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ONBOARDING_STEPS, currentOnboardingStep, validateOnboardingCosts, validateOnboardingProfile, friendlySaveError } from '../shared/onboarding-wizard.js';
import { renderOnboardingWizard as renderWizard } from '../frontend/components/onboarding-wizard-screen.js';

const renderOnboardingWizard = (o) => renderWizard({ steps: ONBOARDING_STEPS, ...o });

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const TECH = /supabase|base real|datos demo|municipio real|service_role|rls|edge function/i;

test('los pasos van en orden y el paso actual se deduce de lo ya hecho', () => {
  assert.deepEqual(ONBOARDING_STEPS.map((s) => s.id), ['ayuntamiento', 'costos', 'camion', 'chofer', 'ruta']);
  assert.equal(currentOnboardingStep({}), 'ayuntamiento');
  assert.equal(currentOnboardingStep({ profileDone: true }), 'costos');
  assert.equal(currentOnboardingStep({ profileDone: true, costsDone: true }), 'camion');
  assert.equal(currentOnboardingStep({ profileDone: true, costsDone: true, vehicle: { id: 1 } }), 'chofer');
  assert.equal(currentOnboardingStep({ profileDone: true, costsDone: true, vehicle: { id: 1 }, driver: { id: 2 } }), 'ruta');
});

test('costos: el precio y el rendimiento se escriben por galón y se guardan por litro', () => {
  const ok = validateOnboardingCosts({ fuelPricePerGallon: '300', operatingDays: '26', hourlyCost: '1200' });
  assert.equal(ok.valid, true);
  assert.equal(ok.values.fuelPrice, Math.round((300 / 3.785411784) * 10000) / 10000);
  assert.equal(ok.values.operatingDays, 26);
  assert.equal(ok.values.hourlyCost, 1200);
  assert.equal(validateOnboardingCosts({ fuelPricePerGallon: '', operatingDays: '26', hourlyCost: '1200' }).valid, false);
  assert.equal(validateOnboardingCosts({ fuelPricePerGallon: '300', operatingDays: '40', hourlyCost: '1200' }).valid, false, 'máximo 31 días al mes');
  assert.equal(validateOnboardingCosts({ fuelPricePerGallon: '300', operatingDays: '26', hourlyCost: '-5' }).valid, false);
  assert.ok(validateOnboardingCosts({ fuelPricePerGallon: 'abc', operatingDays: '26', hourlyCost: '1' }).errors.every((e) => !TECH.test(e)));
});

test('datos del ayuntamiento: el nombre oficial es obligatorio y el correo debe ser válido', () => {
  assert.equal(validateOnboardingProfile({ officialName: '', email: '' }).valid, false);
  assert.equal(validateOnboardingProfile({ officialName: 'Ayuntamiento de Laguna Salada', email: 'no' }).valid, false);
  const ok = validateOnboardingProfile({ officialName: ' Ayuntamiento de Laguna Salada ', email: 'a@b.do', phone: '809-555-0100', address: 'Calle 1' });
  assert.equal(ok.valid, true);
  assert.equal(ok.profile.officialName, 'Ayuntamiento de Laguna Salada');
});

test('los errores al guardar no muestran detalles técnicos', () => {
  for (const raw of ['No se pudo crear el vehículo en la base real: duplicate key value violates unique constraint', 'JWT expired', 'fetch failed', 'permission denied for table vehicles', '']) {
    const msg = friendlySaveError(raw);
    assert.ok(msg.length > 10); assert.ok(!TECH.test(msg), msg); assert.ok(!/duplicate|jwt|permission|constraint/i.test(msg), msg);
  }
  assert.match(friendlySaveError('duplicate key value violates unique constraint "vehicles_code_key"'), /ya existe|ya está/i);
});

test('ninguna pantalla del arranque menciona Supabase ni lenguaje técnico', () => {
  for (const step of ONBOARDING_STEPS.map((s) => s.id)) {
    const html = renderOnboardingWizard({ step, vehicleUnit: 'SW-LS-01', error: 'Escribe el nombre oficial.' });
    assert.ok(!TECH.test(html.replace(/<[^>]+>/g, ' ')), `${step}: ${html.match(TECH)?.[0]}`);
  }
});

test('todo campo tiene una etiqueta visible (no solo placeholder) y el de paradas se explica', () => {
  for (const step of ['ayuntamiento', 'costos', 'camion', 'chofer']) {
    const html = renderOnboardingWizard({ step, vehicleUnit: 'SW-LS-01' });
    const inputs = [...html.matchAll(/<(input|select)\b[^>]*>/g)].filter((m) => !/type="hidden"/.test(m[0]));
    assert.ok(inputs.length >= 1, step);
    for (const [tag] of inputs) {
      const id = tag.match(/\bid="([^"]+)"/)?.[1];
      assert.ok(id, `${step}: campo sin id: ${tag}`);
      assert.match(html, new RegExp(`<label[^>]*for="${id}"[^>]*>[^<]*\\S`), `${step}: sin etiqueta visible para #${id}`);
    }
  }
  const camion = renderOnboardingWizard({ step: 'camion' });
  assert.match(camion, /Paradas máximas por viaje/); assert.match(camion, /antes de ir a descargar/i);
  assert.match(camion, /Rendimiento[^<]*km por galón/i);
});

test('cada paso muestra su avance, un solo botón principal y "Completar después" solo en los datos opcionales', () => {
  for (const step of ONBOARDING_STEPS.map((s) => s.id).filter((id) => id !== 'ruta')) {
    const html = renderOnboardingWizard({ step, vehicleUnit: 'SW-LS-01' });
    assert.equal((html.match(/<li\b/g) ?? []).length, 5, `${step}: 5 pasos`);
    assert.equal((html.match(/class="btn-primary"/g) ?? []).length, 1, `${step}: un botón principal`);
    const hasSkip = /data-onboard="skip"/.test(html);
    assert.equal(hasSkip, step === 'ayuntamiento' || step === 'costos', `${step}: omitir`);
  }
  assert.match(renderOnboardingWizard({ step: 'ayuntamiento' }), /aria-current="step"/);
});

test('los pasos del arranque se conectan en la app y usan el mismo guardado que Configuración', () => {
  const app = read('frontend/app.js');
  assert.match(app, /onboarding-wizard-screen\.js/); assert.match(app, /steps: ONBOARDING_STEPS/); assert.match(app, /shared\/onboarding-wizard\.js/);
  assert.match(app, /saveMunicipalityProfile\(client, municipalityId/);
  assert.ok(!/queda en Supabase/.test(app), 'el texto técnico viejo ya no está');
  assert.ok(!/id="onboardVehicleMaxStops"[^>]*placeholder/.test(app), 'el campo de paradas ya no es solo un placeholder');
});

test('al recargar el asistente retoma lo ya guardado y conserva logo y firmantes (Codex P2)', () => {
  const app = read('frontend/app.js');
  const show = app.slice(app.indexOf('function showOnboardingOverlay'), app.indexOf('const onboardValue'));
  assert.match(show, /onboardingProfileDone = isProfileConfigured\(municipalityProfile\)/);
  assert.match(show, /onboardingCostsDone = impactCostParametersConfigured/);
  assert.match(app, /logo: municipalityProfile\.logo, signers: municipalityProfile\.signers/);
});

test('la tarjeta del asistente hace scroll en pantallas cortas (Codex P2)', () => {
  const css = read('frontend/styles/legacy-theme.css');
  assert.match(css, /\.onboarding-overlay\s*\{[^}]*overflow-y:\s*auto/);
  assert.match(css, /\.onboarding-card\s*\{[^}]*margin:\s*auto/);
});
