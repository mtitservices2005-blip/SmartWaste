import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildManifest, checkManifest } from '../scripts/legal-docs.mjs';

const doc = (id, extra = '', estado = 'borrador') =>
  `---\nid: ${id}\ntitulo: T ${id}\nversion: 0.1\nvigencia: 2026-12-10\nestado: ${estado}\naudiencia: público\n---\n## Uno\ntexto ${extra}\n`;

const dir = await mkdtemp(join(tmpdir(), 'legal-'));
try {
  await writeFile(join(dir, 'b-doc.md'), doc('b-doc', '[[POR DEFINIR: x]] [[POR DEFINIR: y]]'));
  await writeFile(join(dir, 'a-doc.md'), doc('a-doc'));
  await writeFile(join(dir, '_PLANTILLA.md'), 'ignorado sin front matter');
  await writeFile(join(dir, 'README.md'), 'ignorado');

  const m = await buildManifest(dir);
  assert.deepEqual(m.documents.map((d) => d.id), ['a-doc', 'b-doc']);
  assert.match(m.documents[0].sha256, /^[0-9a-f]{64}$/);
  assert.equal(m.documents[0].pendientes, 0);
  assert.equal(m.documents[1].pendientes, 2);
  assert.equal(m.documents[1].archivo, 'b-doc.md');

  const manifestPath = join(dir, 'manifest.json');
  await writeFile(manifestPath, JSON.stringify(m, null, 2) + '\n');
  assert.deepEqual(await checkManifest(dir, manifestPath), []);

  await writeFile(join(dir, 'a-doc.md'), doc('a-doc', 'cambio'));
  assert.deepEqual(await checkManifest(dir, manifestPath), ['desactualizado: a-doc']);

  await writeFile(join(dir, 'a-doc.md'), doc('a-doc'));
  await writeFile(join(dir, 'c-doc.md'), doc('c-doc'));
  assert.deepEqual(await checkManifest(dir, manifestPath), ['falta en manifiesto: c-doc']);

  await rm(join(dir, 'c-doc.md'));
  await rm(join(dir, 'b-doc.md'));
  assert.deepEqual(await checkManifest(dir, manifestPath), ['sobra en manifiesto: b-doc']);

  await writeFile(join(dir, 'z.md'), doc('z-otro'));
  await assert.rejects(buildManifest(dir), /z\.md.*no coincide/s);
  await rm(join(dir, 'z.md'));

  await writeFile(join(dir, 'dup.md'), doc('a-doc'));
  await assert.rejects(buildManifest(dir), /no coincide|duplicado/);
  await rm(join(dir, 'dup.md'));

  await writeFile(join(dir, 'sin.md'), 'sin front matter');
  await assert.rejects(buildManifest(dir), /front-matter-missing:.*sin\.md/);
} finally {
  await rm(dir, { recursive: true, force: true });
}
console.log('legal-manifest ok');
