// SW-134: pantallas del arranque guiado. Solo pintan el modelo que reciben (los pasos llegan desde app.js, los componentes no
// importan de shared/); todo texto va escapado y sin lenguaje técnico.
import { escapeHtml as e } from './button.js';

const field = (id, label, input, hint = '') => `<div class="onboard-field"><label for="${id}">${label}</label>${input}${hint ? `<p class="onboard-hint">${hint}</p>` : ''}</div>`;
const text = (id, value = '', { type = 'text', placeholder = '', mode = '', max = '' } = {}) => `<input id="${id}" type="${type}" value="${e(value)}"${placeholder ? ` placeholder="${e(placeholder)}"` : ''}${mode ? ` inputmode="${mode}"` : ''}${max ? ` maxlength="${max}"` : ''} autocomplete="off">`;

function stepsBar(steps, step) {
  const at = steps.findIndex((s) => s.id === step);
  return `<ol class="onboarding-steps" aria-label="Pasos de la configuración inicial">${steps.map((s, i) => `<li class="${i < at ? 'done' : i === at ? 'active' : ''}"${i === at ? ' aria-current="step"' : ''}>${i + 1}. ${e(s.label)}</li>`).join('')}</ol>`;
}

const BODY = {
  ayuntamiento: (v) => ({
    title: 'Cuéntanos de tu ayuntamiento',
    lead: 'Estos datos salen en tus reportes. Solo el nombre es obligatorio.',
    html: field('onboardProfileName', 'Nombre oficial del ayuntamiento', text('onboardProfileName', v.officialName, { max: 120, placeholder: 'Ejemplo: Ayuntamiento de Laguna Salada' }))
      + field('onboardProfileEmail', 'Correo de contacto <span>(opcional)</span>', text('onboardProfileEmail', v.email, { type: 'email', max: 120 }))
      + field('onboardProfilePhone', 'Teléfono <span>(opcional)</span>', text('onboardProfilePhone', v.phone, { type: 'tel', max: 30 }))
      + field('onboardProfileAddress', 'Dirección <span>(opcional)</span>', text('onboardProfileAddress', v.address, { max: 160 })),
    button: 'Guardar y seguir', skip: true
  }),
  costos: (v) => ({
    title: 'Costos de tu operación',
    lead: 'Con esto calculamos cuánto ahorras con SmartWaste. Puedes cambiarlos después en Configuración.',
    html: field('onboardFuelPrice', 'Precio del combustible (RD$ por galón)', text('onboardFuelPrice', v.fuelPricePerGallon, { mode: 'decimal', placeholder: 'Ejemplo: 300' }))
      + field('onboardOperatingDays', 'Días de operación por mes', text('onboardOperatingDays', v.operatingDays ?? '26', { mode: 'numeric' }), 'Los días del mes en que salen tus camiones.')
      + field('onboardHourlyCost', 'Costo de operación por hora (RD$)', text('onboardHourlyCost', v.hourlyCost, { mode: 'decimal', placeholder: 'Ejemplo: 1200' }), 'Lo que cuesta tener un camión con su equipo trabajando una hora.'),
    button: 'Guardar y seguir', skip: true
  }),
  camion: (v) => ({
    title: 'Registra tu primer camión',
    lead: 'Después podrás agregar los demás desde Flota.',
    html: field('onboardVehicleUnit', 'Nombre o número del camión', text('onboardVehicleUnit', v.unit, { placeholder: 'Ejemplo: SW-LS-01', max: 40 }))
      + field('onboardVehiclePlate', 'Matrícula <span>(opcional)</span>', text('onboardVehiclePlate', v.plate, { max: 20 }))
      + field('onboardVehicleEfficiency', 'Rendimiento (km por galón) <span>(opcional)</span>', text('onboardVehicleEfficiency', v.efficiency, { mode: 'decimal', placeholder: 'Ejemplo: 8' }), 'Cuántos kilómetros recorre con un galón. Sirve para calcular el combustible.')
      + field('onboardVehicleFuelType', 'Combustible', `<select id="onboardVehicleFuelType"><option value="diesel"${v.fuelType !== 'gasolina' ? ' selected' : ''}>Diésel</option><option value="gasolina"${v.fuelType === 'gasolina' ? ' selected' : ''}>Gasolina</option></select>`)
      + field('onboardVehicleMaxStops', 'Paradas máximas por viaje', text('onboardVehicleMaxStops', v.maxStops ?? '20', { mode: 'numeric' }), 'Cuántas paradas hace el camión antes de ir a descargar. Si no lo sabes, deja 20.'),
    button: 'Siguiente: chofer', skip: false
  }),
  chofer: (v) => ({
    title: 'Registra a tu primer chofer',
    lead: `Camión registrado: <b>${e(v.vehicleUnit)}</b>.`,
    html: field('onboardDriverName', 'Nombre y apellido', text('onboardDriverName', v.driverName, { max: 80 }))
      + field('onboardDriverPhone', 'Teléfono <span>(opcional)</span>', text('onboardDriverPhone', v.driverPhone, { type: 'tel', max: 30 }))
      + field('onboardDriverEmail', 'Correo <span>(opcional)</span>', text('onboardDriverEmail', v.driverEmail, { type: 'email', max: 120 }), 'Con el correo podrás darle acceso a la app del conductor.'),
    button: 'Siguiente: primera ruta', skip: false
  }),
  ruta: (v) => ({
    title: 'Ahora dibuja tu primera ruta', lead: 'Te llevamos al mapa con todo listo.',
    html: v.driverName ? `<div class="onboard-share"><p><b>Envíale la app a ${e(v.driverName)}</b></p><p class="onboard-hint">Así podrá descargarla en su celular y entrar con su correo.</p><div class="controls"><button type="button" data-driver-share="whatsapp">Enviar por WhatsApp</button><button type="button" data-driver-share="copy">Copiar enlace</button></div></div>` : '',
    button: 'Ir al mapa', skip: false
  })
};

export function renderOnboardingWizard({ steps = [], step = 'ayuntamiento', values = {}, error = '', busy = false, vehicleUnit = '', driverName = '' } = {}) {
  const body = (BODY[step] ?? BODY.ayuntamiento)({ ...values, vehicleUnit: vehicleUnit || values.vehicleUnit || '', driverName: driverName || values.driverName || '' });
  return `<div id="onboardingOverlay" class="onboarding-overlay" role="dialog" aria-modal="true" aria-label="Configuración inicial">
    <div class="onboarding-card card">
      <p class="eyebrow">Configuración inicial</p>
      <h2>${e(body.title)}</h2>
      <p class="demo">${body.lead} Lo que registres aquí es real y queda guardado en tu cuenta.</p>
      ${stepsBar(steps, step)}
      <div class="onboard-fields">${body.html}</div>
      <p id="onboardStatus" class="demo" role="status">${error ? e(error) : ''}</p>
      <div class="controls"><button type="button" class="btn-primary" data-onboard="${step}"${busy ? ' disabled' : ''}>${busy ? 'Guardando…' : e(body.button)}</button>${body.skip ? '<button type="button" class="btn-ghost" data-onboard="skip">Completar después</button>' : ''}</div>
    </div>
  </div>`;
}
