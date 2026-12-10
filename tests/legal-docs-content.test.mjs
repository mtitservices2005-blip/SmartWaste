import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseLegalDoc, validateLegalDoc, REQUIRED_HEADINGS, checkManifest } from '../scripts/legal-docs.mjs';

const DIR = new URL('../docs/legal/', import.meta.url);
const docs = {};
for (const id of Object.keys(REQUIRED_HEADINGS)) {
  const file = `${id}.md`;
  const raw = await readFile(new URL(file, DIR), 'utf8'); // falla si el archivo no existe
  const parsed = parseLegalDoc(raw, file);
  assert.deepEqual(validateLegalDoc(parsed, file), [], `${file} debe ser válido`);
  assert.equal(parsed.meta.estado, 'borrador', `${file} debe ser borrador hasta la revisión del abogado`);
  for (const h of REQUIRED_HEADINGS[id]) {
    assert.ok(parsed.body.split('\n').includes(`## ${h}`), `${file}: falta la sección "## ${h}"`);
  }
  docs[id] = parsed;
}

const has = (id, ...frases) => {
  for (const f of frases) assert.ok(docs[id].body.includes(f), `${id}: debe contener "${f}"`);
};
const section = (id, titulo) => {
  const lines = docs[id].body.split('\n');
  const i = lines.indexOf(`## ${titulo}`);
  const j = lines.findIndex((l, k) => k > i && l.startsWith('## '));
  return lines.slice(i + 1, j === -1 ? undefined : j).join('\n');
};
const words = (t) => t.split(/\s+/).filter(Boolean).length;

has('acuerdo-tratamiento-datos', 'responsable', 'encargado', 'Supabase', 'Vercel', 'Google', 'Resend',
  '180 días', '5 días hábiles', '10 días hábiles', 'entrenar');
has('contrato-servicio', 'por camión');
has('terminos-uso', 'prueba');
has('politica-privacidad', 'Resend', '180 días', '5 días hábiles', '10 días hábiles', 'encargado', 'cookies',
  'no usa cookies de seguimiento', 'Ubicación precisa', 'Correo electrónico', 'Identificador del dispositivo',
  'Nivel de batería', 'galones de combustible');
assert.equal(docs['politica-privacidad'].meta.audiencia, 'público');
has('aviso-conductor', 'ruta iniciada', 'notificación', '180 días', 'ayuntamiento');
assert.ok(words(docs['aviso-conductor'].body) <= 350, 'aviso-conductor debe leerse en una pantalla (350 palabras)');
assert.equal(docs['aviso-conductor'].meta.audiencia, 'conductor');
const noMuestra = section('aviso-mapa-publico', 'Qué no muestra');
for (const w of ['nombres', 'placas', 'consumo']) assert.ok(noMuestra.includes(w), `"Qué no muestra" debe nombrar ${w}`);
assert.equal(docs['aviso-mapa-publico'].meta.audiencia, 'público');

assert.equal(docs['procedimientos-internos'].meta.audiencia, 'interno');
const inv = section('procedimientos-internos', 'Inventario de datos');
assert.ok(inv.includes('| Dato | Finalidad | Dónde se guarda | Retención |'), 'el inventario debe ser una tabla con esas columnas');
has('procedimientos-internos', '5 días hábiles', '10 días hábiles', 'ayuntamiento');

assert.equal(Object.keys(REQUIRED_HEADINGS).length, 7, 'deben existir siete documentos');
assert.deepEqual(await checkManifest(fileURLToPath(DIR), fileURLToPath(new URL('manifest.json', DIR))), [], 'manifest.json desactualizado: ejecuta node scripts/legal-docs.mjs --write');

// Hallazgos de la revisión final (H1).
has('politica-privacidad', 'Teléfono', 'dirección IP', 'registros técnicos', 'purga automática', 'registro de aceptación');
has('aviso-conductor', 'teléfono', 'purga automática');
has('acuerdo-tratamiento-datos', 'purga automática', 'registro de aceptación');
has('procedimientos-internos', 'purga automática', 'registro de aceptación');
has('aviso-mapa-publico', 'registros técnicos');
for (const id of ['politica-privacidad', 'aviso-mapa-publico']) {
  assert.ok(!docs[id].body.includes('aproximada'), `${id}: el mapa no aproxima la posición, no debe decirlo`);
}
assert.ok(!docs['aviso-mapa-publico'].body.includes('Tampoco registra quién mira'), 'no se puede prometer que nadie registra las visitas');
console.log('legal-docs-content ok');
