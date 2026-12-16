// Textos legales de SmartWaste: normalización, validación y huella SHA-256.
//
// Por qué existe: la constancia de aceptación del ayuntamiento guarda la huella del texto exacto
// que se le mostró. Para que esa huella coincida siempre con el archivo publicado, el texto se
// normaliza antes de calcularla (BOM, saltos CRLF y espacios finales no deben cambiarla).
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const REQUIRED_META = ['id', 'titulo', 'version', 'vigencia', 'estado', 'audiencia'];
export const ESTADOS = ['borrador', 'revisado', 'vigente'];

export function normalizeLegalText(raw) {
  const lines = String(raw)
    .replace(/^﻿/, '')
    .replace(/\r\n?/g, '\n')
    .normalize('NFC')
    .split('\n')
    .map((l) => l.replace(/[ \t]+$/, ''));
  return lines.join('\n').replace(/\n+$/, '') + '\n';
}

export function hashLegalDoc(raw) {
  return createHash('sha256').update(normalizeLegalText(raw), 'utf8').digest('hex');
}

export function parseLegalDoc(raw, file = '(sin nombre)') {
  const lines = normalizeLegalText(raw).split('\n');
  if (lines[0] !== '---') throw new Error(`front-matter-missing: ${file}`);
  const end = lines.indexOf('---', 1);
  if (end === -1) throw new Error(`front-matter-unclosed: ${file}`);
  const meta = {};
  for (const line of lines.slice(1, end)) {
    if (!line.trim()) continue;
    const i = line.indexOf(':');
    if (i === -1) continue;
    meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { meta, body: lines.slice(end + 1).join('\n') };
}

export function findPlaceholders(body) {
  return [...String(body).matchAll(/\[\[POR DEFINIR:\s*([^\]]+?)\s*\]\]/g)].map((m) => m[1]);
}

// Cualquier "[[POR DEFINIR" cuenta como pendiente, aunque esté mal escrito (sin dos puntos, en minúsculas...).
export function countLooseMarkers(text) {
  return (String(text).match(/\[\[\s*por\s+definir/gi) || []).length;
}

export function validateLegalDoc(parsed, file) {
  const { meta, body } = parsed;
  const problems = [];
  for (const k of REQUIRED_META) {
    if (!meta[k]) problems.push(`${file}: falta la clave "${k}"`);
  }
  if (meta.version && !/^\d+\.\d+$/.test(meta.version)) problems.push(`${file}: version inválida "${meta.version}"`);
  if (meta.vigencia && !/^\d{4}-\d{2}-\d{2}$/.test(meta.vigencia)) problems.push(`${file}: vigencia inválida "${meta.vigencia}"`);
  if (meta.estado && !ESTADOS.includes(meta.estado)) problems.push(`${file}: estado inválido "${meta.estado}"`);
  if (meta.id && meta.id !== basename(file, '.md')) problems.push(`${file}: el id "${meta.id}" no coincide con el nombre del archivo`);
  const sueltos = countLooseMarkers(body);
  if (sueltos > findPlaceholders(body).length) problems.push(`${file}: hay un marcador [[POR DEFINIR: motivo]] mal escrito`);
  if (Object.values(meta).some((v) => countLooseMarkers(v) > 0)) problems.push(`${file}: los marcadores [[POR DEFINIR]] no van en el front matter`);
  if (meta.estado && meta.estado !== 'borrador' && sueltos > 0) {
    problems.push(`${file}: estado "${meta.estado}" con [[POR DEFINIR]] pendientes`);
  }
  return problems;
}

const LEGAL_DIR = 'docs/legal';
const MANIFEST = 'docs/legal/manifest.json';

async function loadDocs(dir) {
  const names = (await readdir(dir))
    .filter((n) => n.endsWith('.md') && !n.startsWith('_') && n !== 'README.md')
    .sort();
  const docs = [];
  const problems = [];
  for (const name of names) {
    const raw = await readFile(join(dir, name), 'utf8');
    const parsed = parseLegalDoc(raw, name);
    problems.push(...validateLegalDoc(parsed, name));
    docs.push({ name, raw, parsed });
  }
  const seen = new Set();
  for (const d of docs) {
    if (seen.has(d.parsed.meta.id)) problems.push(`${d.name}: id duplicado "${d.parsed.meta.id}"`);
    seen.add(d.parsed.meta.id);
  }
  if (problems.length) throw new Error(problems.join('\n'));
  return docs;
}

export async function buildManifest(dir) {
  const docs = await loadDocs(dir);
  const documents = docs
    .map(({ name, raw, parsed }) => ({
      id: parsed.meta.id,
      titulo: parsed.meta.titulo,
      version: parsed.meta.version,
      vigencia: parsed.meta.vigencia,
      estado: parsed.meta.estado,
      archivo: name,
      sha256: hashLegalDoc(raw),
      pendientes: findPlaceholders(parsed.body).length
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
  return { documents };
}

export async function checkManifest(dir, manifestPath) {
  const fresh = await buildManifest(dir);
  const saved = JSON.parse(await readFile(manifestPath, 'utf8'));
  const savedById = new Map(saved.documents.map((d) => [d.id, d]));
  const freshById = new Map(fresh.documents.map((d) => [d.id, d]));
  const problems = [];
  for (const [id, d] of freshById) {
    if (!savedById.has(id)) problems.push(`falta en manifiesto: ${id}`);
    else if (savedById.get(id).sha256 !== d.sha256) problems.push(`desactualizado: ${id}`);
  }
  for (const id of savedById.keys()) {
    if (!freshById.has(id)) problems.push(`sobra en manifiesto: ${id}`);
  }
  return problems;
}

async function main(argv) {
  if (argv.includes('--write')) {
    const m = await buildManifest(LEGAL_DIR);
    await writeFile(MANIFEST, JSON.stringify(m, null, 2) + '\n');
    console.log(`manifiesto escrito: ${m.documents.length} documentos`);
  } else if (argv.includes('--check')) {
    const problems = await checkManifest(LEGAL_DIR, MANIFEST);
    for (const p of problems) console.log(p);
    process.exitCode = problems.length ? 1 : 0;
  } else if (argv.includes('--pendientes')) {
    for (const { parsed } of await loadDocs(LEGAL_DIR)) {
      for (const motivo of findPlaceholders(parsed.body)) console.log(`${parsed.meta.id}: ${motivo}`);
    }
  } else {
    console.log('uso: node scripts/legal-docs.mjs --write | --check | --pendientes');
    process.exitCode = 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
}

// Secciones "## ..." obligatorias por documento. La prueba tests/legal-docs-content.test.mjs las exige.
export const REQUIRED_HEADINGS = {
  'contrato-servicio': ['Objeto', 'Licencia y precio por camión', 'Vigencia y terminación', 'Soporte', 'Confidencialidad', 'Propiedad de los datos', 'Ley aplicable'],
  'acuerdo-tratamiento-datos': ['Partes y roles', 'Finalidades', 'Datos tratados', 'Personas afectadas', 'Medidas de seguridad', 'Subencargados', 'Retención y borrado', 'Derechos de los titulares', 'Incidentes', 'Auditoría', 'Transferencias internacionales'],
  'terminos-uso': ['Cuentas y roles', 'Uso aceptable', 'Responsabilidad del ayuntamiento', 'Datos demo y de prueba', 'Disponibilidad'],
  'politica-privacidad': ['Quién es responsable y quién encargado', 'Datos que se tratan', 'Para qué se usan', 'Con quién se comparten', 'Ubicación en segundo plano', 'Qué ve el público', 'Conservación', 'Derechos y plazos', 'Seguridad', 'Menores', 'Cambios', 'Contacto'],
  'aviso-conductor': ['Qué se registra', 'Cuándo empieza y termina', 'Quién lo ve', 'Cuánto tiempo se guarda', 'Tus derechos', 'Contacto'],
  'aviso-mapa-publico': ['Qué muestra', 'Qué no muestra', 'Cuándo aparece un camión', 'Contacto'],
  'procedimientos-internos': ['Inventario de datos', 'Subencargados', 'Solicitud de derechos', 'Incidentes de seguridad', 'Manual de seguridad']
};
