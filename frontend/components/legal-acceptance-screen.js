// SW-150 (H3): pantalla de aceptación de los documentos legales. HTML puro; todo texto dinámico pasa por escapeHtml.
// Dos estados: (1) faltan datos del ayuntamiento -> se piden aquí (el administrador aún no puede entrar a Configuración);
// (2) documentos + firmante + declaración + confirmación de identidad -> "Aceptar y continuar".
import { escapeHtml as e } from './button.js';
// La frase de declaración llega por parámetro (los componentes solo importan de ./; la fuente única es shared/legal-acceptance.js).

const FIELD_LABELS = {
  nombre_oficial: 'Nombre oficial del ayuntamiento',
  domicilio: 'Domicilio',
  representante_nombre: 'Nombre de quien representa al ayuntamiento',
  representante_cargo: 'Cargo de esa persona',
  contacto_responsable: 'Correo o teléfono de contacto para asuntos de datos'
};

function dataForm({ data, missing, busy, errorMessage }) {
  const rows = Object.entries(FIELD_LABELS).map(([key, label]) => `<label for="legal-${key}">${e(label)}</label>
    <input id="legal-${key}" data-legal-field="${key}" type="text" value="${e(data?.[key] ?? '')}"${missing.includes(key) ? ' aria-invalid="true"' : ''} required>`).join('\n');
  return `<h1>Antes de empezar, completa los datos del ayuntamiento</h1>
    <p>Los documentos legales se redactan con estos datos. Solo se piden una vez y puedes cambiarlos después en Configuración.</p>
    <form class="sw-legal__form" data-legal-data-form novalidate>${rows}
      <p class="sw-legal__error" role="alert">${e(errorMessage)}</p>
      <button type="button" class="sw-btn sw-btn--primary" data-legal-save${busy ? ' disabled aria-busy="true"' : ''}>Guardar datos</button>
    </form>`;
}

function documentBlock(doc) {
  return `<article class="sw-legal__doc" aria-labelledby="legal-title-${e(doc.id)}">
    <h2 id="legal-title-${e(doc.id)}">${e(doc.titulo)} <small>versión ${e(doc.version)}</small></h2>
    <div class="sw-legal__text" data-legal-doc="${e(doc.id)}" tabindex="0" role="region" aria-label="${e(doc.titulo)}" style="white-space:pre-wrap;max-height:18rem;overflow:auto">${e(doc.text)}</div>
  </article>`;
}

export function renderLegalAcceptance({ documents = [], errorMessage = '', canSubmit = false, busy = false, missing = [], data = {}, reauth = 'password', signer = {}, declaracion = '' } = {}) {
  const body = missing.length
    ? dataForm({ data, missing, busy, errorMessage })
    : `<h1>Documentos para el ayuntamiento</h1>
    <p>Lee los documentos hasta el final. Al aceptar, queda una constancia con la fecha, tu nombre y la versión exacta que leíste.</p>
    ${documents.map(documentBlock).join('\n')}
    <form class="sw-legal__form" data-legal-form novalidate>
      <label for="legal-nombre">Tu nombre completo</label>
      <input id="legal-nombre" name="nombre" type="text" autocomplete="name" value="${e(signer.nombre ?? '')}" required>
      <label for="legal-cargo">Tu cargo</label>
      <input id="legal-cargo" name="cargo" type="text" value="${e(signer.cargo ?? '')}" required>
      <label class="sw-legal__declaration"><input type="checkbox" data-legal-declaration> ${e(declaracion)}</label>
      ${reauth === 'google'
    ? '<p>Para confirmar que eres tú, vuelve a entrar con Google.</p><button type="button" class="sw-login__google" data-legal-google>Confirmar con Google</button>'
    : '<label for="legal-password">Tu contraseña (para confirmar que eres tú; si acabas de entrar puedes dejarla vacía)</label><input id="legal-password" name="password" type="password" autocomplete="current-password" required>'}
      <p class="sw-legal__error" role="alert">${e(errorMessage)}</p>
      <button type="button" class="sw-btn sw-btn--primary" data-legal-submit${canSubmit && !busy ? '' : ' disabled'}${busy ? ' aria-busy="true"' : ''}>Aceptar y continuar</button>
    </form>`;
  return `<section class="sw-legal" aria-label="Aceptación de documentos legales">${body}</section>`;
}
