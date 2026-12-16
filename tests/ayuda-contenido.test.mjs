// H4: los artículos reales del centro de ayuda existen, son válidos y cumplen el estilo (docs/UX_COPY_GUIDE.md).
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArticle, validateArticle } from '../scripts/ayuda-lib.mjs';
import { buildAyuda } from '../scripts/build-ayuda.mjs';

// id → sección y audiencia. Las tareas siguientes añaden sus artículos aquí.
export const REQUIRED = {
  // Sección 1 · Empezar
  'que-es-smartwaste': { seccion: '1', audiencia: 'todos' },
  'primera-vez': { seccion: '1', audiencia: 'todos' },
  'contrasena-o-google': { seccion: '1', audiencia: 'todos' },
  'roles-y-permisos': { seccion: '1', audiencia: 'todos' },
  // Sección 2 · Primeros pasos del ayuntamiento
  'datos-del-ayuntamiento': { seccion: '2', audiencia: 'administrador' },
  'aceptar-terminos': { seccion: '2', audiencia: 'administrador' },
  'lista-primeros-pasos': { seccion: '2', audiencia: 'administrador' },
  'registrar-camiones-y-conductores': { seccion: '2', audiencia: 'administrador' },
  // Sección 3 · Rutas y corridas
  'crear-y-dibujar-una-ruta': { seccion: '3', audiencia: 'administrador' },
  'hora-de-inicio-y-repeticion': { seccion: '3', audiencia: 'administrador' },
  'asignar-camion-y-conductor': { seccion: '3', audiencia: 'administrador' },
  'ver-corridas-en-vivo': { seccion: '3', audiencia: 'despachador' },
  'marcar-corrida-de-prueba': { seccion: '3', audiencia: 'administrador' },
  // Sección 9 · Problemas frecuentes
  'no-puedo-entrar': { seccion: '9', audiencia: 'todos' },
  'no-veo-mi-ruta': { seccion: '9', audiencia: 'todos' },
  'camion-no-se-mueve-en-el-mapa': { seccion: '9', audiencia: 'todos' },
  'la-app-se-cierra': { seccion: '9', audiencia: 'todos' },
  'datos-que-parecen-incorrectos': { seccion: '9', audiencia: 'todos' },
  'instalar-el-apk': { seccion: '6', audiencia: 'conductor' },
  'iniciar-y-terminar-ruta': { seccion: '6', audiencia: 'conductor' },
  'que-se-envia-y-cuando': { seccion: '6', audiencia: 'conductor' },
  'trabajar-sin-internet': { seccion: '6', audiencia: 'conductor' },
  'registrar-combustible': { seccion: '6', audiencia: 'conductor' }
};

const MAX_WORDS = { '6': 250 };
for (const [id, want] of Object.entries(REQUIRED)) {
  const file = `docs/ayuda/${id}.md`;
  assert.ok(existsSync(file), `no existe ${file}`);
  const parsed = parseArticle(readFileSync(file, 'utf8'), `${id}.md`);
  assert.deepEqual(validateArticle(parsed, `${id}.md`), [], id);
  assert.equal(parsed.meta.seccion, want.seccion, `${id}: sección`);
  assert.equal(parsed.meta.audiencia, want.audiencia, `${id}: audiencia`);
  const words = parsed.body.split(/\s+/).filter(Boolean).length;
  assert.ok(words >= 80 && words <= (MAX_WORDS[want.seccion] ?? 450), `${id}: ${words} palabras fuera del rango`);
  assert.ok(!/\[\[POR DEFINIR/.test(parsed.body), `${id}: marcador pendiente`);
  assert.ok(!/\bdemo\b/i.test(parsed.body), `${id}: no hablar de "demo" en la ayuda`);
  assert.ok(!/\blitros?\b/i.test(parsed.body), `${id}: el combustible va en galones`);
}

// Todo el contenido compila junto (enlaces internos, Markdown seguro)
buildAyuda({ srcDir: 'docs/ayuda', outDir: mkdtempSync(join(tmpdir(), 'ayuda-contenido-')) });

console.log('ayuda-contenido ok');

// Transparencia de ubicación: lo que la app le dice al conductor debe coincidir con la ayuda.
{
  const body = parseArticle(readFileSync('docs/ayuda/que-se-envia-y-cuando.md', 'utf8'), 'que-se-envia-y-cuando.md').body;
  assert.ok(/solo durante una ruta iniciada por el conductor/i.test(body), 'ubicación: solo durante una ruta iniciada');
  assert.ok(body.includes('SmartWaste está registrando tu recorrido'), 'ubicación: notificación fija');
}
