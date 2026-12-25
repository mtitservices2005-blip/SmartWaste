// H3: huellas, cadena de huellas, validación del firmante y qué documentos legales faltan por aceptar.
import { LEGAL_FIELDS } from './legal-render.js';
// Módulo puro: lo usan la Edge Function (Deno) y la pantalla (navegador).
export const REQUIRED_DOCUMENTS = ['acuerdo-tratamiento-datos', 'terminos-uso'];
export const DECLARACION = 'Tengo facultad para obligar al Ayuntamiento y acepto estos documentos';

// Campos del registro, en orden fijo: lo único que entra en la huella del eslabón.
const RECORD_FIELDS = ['municipality_id', 'user_id', 'email', 'signer_name', 'signer_role', 'document_id', 'document_version', 'document_sha256', 'template_sha256', 'accepted_at', 'auth_method', 'read_to_end', 'ip', 'user_agent', 'rendered_data'];

export async function sha256Hex(text) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// JSON de una lista: un salto de línea o una comilla dentro de un campo no puede pasar por otro campo.
// La fecha se normaliza a ISO con milisegundos (Postgres la devuelve como "…:00.12+00:00") y los datos del
// ayuntamiento van como lista en orden fijo: así la huella se puede recalcular desde lo que devuelve la base.
function canonicalField(rec, field) {
  const value = rec?.[field];
  if (value === undefined || value === null) return null;
  if (field === 'accepted_at') { const d = new Date(value); return Number.isNaN(d.getTime()) ? String(value) : d.toISOString(); }
  if (field === 'rendered_data') return LEGAL_FIELDS.map((k) => (value?.[k] === undefined ? null : value[k]));
  return value;
}

export function canonicalRecord(rec) {
  return JSON.stringify(RECORD_FIELDS.map((f) => canonicalField(rec, f)));
}

// Recalcula la cadena de un municipio (filas en orden de creación, tal como las devuelve la base).
export async function verifyChain(rows) {
  let prev = null;
  for (const [index, row] of (rows ?? []).entries()) {
    if ((row.prev_hash ?? null) !== prev) return { ok: false, index, reason: 'eslabon-previo' };
    if (row.record_hash !== await chainHash(prev, row)) return { ok: false, index, reason: 'huella' };
    prev = row.record_hash;
  }
  return { ok: true, count: (rows ?? []).length };
}

export function chainHash(prevHash, rec) {
  return sha256Hex(`${prevHash ?? ''}\n${canonicalRecord(rec)}`);
}

const words = (s) => String(s ?? '').trim().split(/\s+/).filter(Boolean);

export function validateSigner(input) {
  const errors = [];
  const nombre = String(input?.nombre ?? '').replace(/\s+/g, ' ').trim();
  const cargo = String(input?.cargo ?? '').replace(/\s+/g, ' ').trim();
  if (words(nombre).length < 2) errors.push('Escribe tu nombre completo.');
  else if (nombre.length > 120) errors.push('El nombre es demasiado largo.');
  else if (/[<>]/.test(nombre)) errors.push('El nombre no puede llevar los signos < o >.');
  if (!cargo) errors.push('Escribe tu cargo.');
  else if (cargo.length > 80) errors.push('El cargo es demasiado largo.');
  else if (/[<>]/.test(cargo)) errors.push('El cargo no puede llevar los signos < o >.');
  if (input?.declaracion !== DECLARACION) errors.push('Marca la declaración para continuar.');
  if (input?.leidoCompleto !== true) errors.push('Lee los documentos hasta el final antes de aceptar.');
  return { ok: errors.length === 0, errors };
}

// Ids obligatorios cuya última aceptación no corresponde a la plantilla vigente del manifiesto.
export function pendingDocuments({ manifest, accepted, required = REQUIRED_DOCUMENTS } = {}) {
  const docs = Array.isArray(manifest?.documents) ? manifest.documents : [];
  const done = Array.isArray(accepted) ? accepted : [];
  return required.filter((id) => {
    const current = docs.find((d) => d?.id === id);
    if (!current) return true;
    return !done.some((a) => a?.document_id === id && a?.template_sha256 === current.sha256);
  });
}
