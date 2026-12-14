// H4: biblioteca del centro de ayuda. Sin dependencias: front matter, un subconjunto seguro de Markdown y
// normalización para el buscador. Los artículos viven en docs/ayuda/*.md y los convierte scripts/build-ayuda.mjs.
import { basename } from 'node:path';

export const AUDIENCIAS = ['todos', 'administrador', 'despachador', 'conductor'];
export const REQUIRED_META = ['id', 'titulo', 'seccion', 'audiencia', 'lectura', 'version_app', 'actualizado'];

// El repo se usa en Windows: BOM, CRLF y CR sueltos no deben cambiar el resultado.
export function normalizeText(raw) {
  return String(raw).replace(/^﻿/, '').replace(/\r\n?/g, '\n').normalize('NFC');
}

export function parseArticle(raw, file) {
  const lines = normalizeText(raw).split('\n');
  if (lines[0] !== '---') throw new Error(`front-matter-missing: ${file}`);
  const end = lines.indexOf('---', 1);
  if (end === -1) throw new Error(`front-matter-unclosed: ${file}`);
  const meta = {};
  for (const line of lines.slice(1, end)) {
    const i = line.indexOf(':');
    if (i === -1) continue;
    meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { meta, body: lines.slice(end + 1).join('\n').replace(/^\n+/, '') };
}

export function validateArticle(parsed, file) {
  const { meta } = parsed;
  const problems = [];
  for (const key of REQUIRED_META) {
    if (!meta[key]) problems.push(`${file}: falta ${key}`);
  }
  if (meta.id && meta.id !== basename(file, '.md')) problems.push(`${file}: id "${meta.id}" no coincide con el nombre del archivo`);
  if (meta.seccion && !(/^\d+$/.test(meta.seccion) && Number(meta.seccion) >= 1 && Number(meta.seccion) <= 10)) problems.push(`${file}: seccion debe ser un número de 1 a 10`);
  if (meta.audiencia && !AUDIENCIAS.includes(meta.audiencia)) problems.push(`${file}: audiencia debe ser una de ${AUDIENCIAS.join(', ')}`);
  if (meta.lectura && !/^[1-9]\d*$/.test(meta.lectura)) problems.push(`${file}: lectura debe ser un número entero de minutos`);
  if (meta.actualizado && !/^\d{4}-\d{2}-\d{2}$/.test(meta.actualizado)) problems.push(`${file}: actualizado debe tener el formato AAAA-MM-DD`);
  return problems;
}

export function searchNormalize(s) {
  return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function linkHref(dest) {
  if (/^(https:\/\/[^\s]+|mailto:[^\s]+|#[\w-]+)$/.test(dest)) return dest;
  const rel = /^\.\/([a-z0-9-]+)(#[\w-]+)?$/.exec(dest);
  if (rel) return `./${rel[1]}.html${rel[2] ?? ''}`;
  throw new Error(`enlace-no-permitido: ${dest}`);
}

// Todo se escapa primero; después se reconocen código, enlaces y negrita sobre el texto ya escapado.
function inline(text) {
  const codes = [];
  let out = escapeHtml(text).replace(/`([^`]+)`/g, (_, c) => { codes.push(`<code>${c}</code>`); return `\u0000${codes.length - 1}\u0000`; });
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, dest) => `<a href="${linkHref(dest.replace(/&amp;/g, '&')).replace(/&/g, '&amp;')}">${label}</a>`);
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  return out.replace(/\u0000(\d+)\u0000/g, (_, i) => codes[Number(i)]);
}

const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

export function markdownToHtml(md) {
  const lines = normalizeText(md).split('\n');
  const html = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const heading = /^(#{2,3}) (.+)$/.exec(line);
    if (heading) { html.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`); i++; continue; }
    if (/^\|/.test(line) && /^\|?\s*:?-{3,}/.test(lines[i + 1] ?? '')) {
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) { rows.push(cells(lines[i])); i++; }
      html.push(`<div class="wrap"><table>\n<thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead>\n<tbody>\n${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('\n')}\n</tbody>\n</table></div>`);
      continue;
    }
    const list = /^(-|\d+\.) /.exec(line);
    if (list) {
      const tag = list[1] === '-' ? 'ul' : 'ol';
      const re = tag === 'ul' ? /^- (.*)$/ : /^\d+\. (.*)$/;
      const items = [];
      while (i < lines.length && re.test(lines[i])) { items.push(re.exec(lines[i])[1]); i++; }
      html.push(`<${tag}>\n${items.map((t) => `<li>${inline(t)}</li>`).join('\n')}\n</${tag}>`);
      continue;
    }
    const para = [line.trim()];
    i++;
    while (i < lines.length && lines[i].trim() && !/^(#{2,3} |- |\d+\. |\|)/.test(lines[i])) { para.push(lines[i].trim()); i++; }
    html.push(`<p>${inline(para.join(' '))}</p>`);
  }
  return html.join('\n');
}
