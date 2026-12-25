// H3: los textos de docs/legal/ son plantillas. Solo estos datos propios del ayuntamiento se insertan, con marcadores
// {{ayuntamiento.campo}} de lista cerrada. Una sola pasada: lo insertado nunca se vuelve a interpretar.
export const LEGAL_FIELDS = ['nombre_oficial', 'domicilio', 'representante_nombre', 'representante_cargo', 'contacto_responsable'];

// Misma normalización que scripts/legal-docs.mjs (la que fija la huella del manifiesto): el texto generado no debe
// depender de CRLF/LF, BOM ni espacios finales, o la huella del navegador y la de la función nunca coincidirían.
export function normalizeLegalText(raw) {
  const lines = String(raw)
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .normalize('NFC')
    .split('\n')
    .map((l) => l.replace(/[ \t]+$/, ''));
  return lines.join('\n').replace(/\n+$/, '') + '\n';
}

const MAX_VALUE = 200;
const MARKER = /\{\{([^{}]*)\}\}/g;

function cleanValue(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_VALUE);
}

// Devuelve { text, missing }. Lanza "marcador-no-permitido: ..." con cualquier {{...}} fuera de la lista cerrada.
export function renderLegalDocument(templateText, data = {}) {
  const missing = [];
  const text = normalizeLegalText(templateText).replace(MARKER, (whole, inner) => {
    const m = /^\s*ayuntamiento\.([a-z_]+)\s*$/.exec(inner);
    if (!m || !LEGAL_FIELDS.includes(m[1])) throw new Error(`marcador-no-permitido: ${whole}`);
    const field = m[1];
    const value = Object.hasOwn(data ?? {}, field) ? cleanValue(data[field]) : '';
    if (!value) { if (!missing.includes(field)) missing.push(field); return `{{ayuntamiento.${field}}}`; }
    return value;
  });
  return { text, missing };
}
