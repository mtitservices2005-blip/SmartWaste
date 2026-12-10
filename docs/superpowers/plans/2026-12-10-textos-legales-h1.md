# Textos legales (H1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dejar en `docs/legal/` siete borradores de textos legales con versión y huella SHA-256 verificable, listos para enviar al abogado dominicano.

**Architecture:** Cada documento es un Markdown con front matter (`id`, `version`, `vigencia`, `estado`). Un módulo pequeño sin dependencias normaliza el texto, valida la estructura y calcula la huella; un `manifest.json` generado guarda la huella de cada documento. Una prueba comprueba que cada documento tiene sus secciones obligatorias y que el manifiesto no está desactualizado. Nada de esto toca la app ni la base de datos.

**Tech Stack:** Node ESM sin dependencias nuevas (`node:crypto`, `node:fs/promises`), pruebas con `node:assert/strict` ejecutadas archivo por archivo, como el resto de `tests/`.

**Spec:** Documento aprobado "SmartWaste · Centro de ayuda, privacidad y constancia de aceptación" (https://claude.ai/artifact/NqUiBgLxcAs5z8RMpCBCez), Partes B, C y E. Este plan implementa solo el hito H1 de esa tabla. H2 a H6 tendrán planes propios.

## Global Constraints

- Rama dedicada para este hito: `docs/legal-textos-h1`, creada desde `origin/main`. Nunca trabajar sobre `main` ni mezclar con otro hito (reglas 1 y 2 de `CLAUDE.md`).
- No hacer merge. Detenerse antes de `git commit`, `git push` o PR hasta recibir autorización explícita del Project Owner (reglas 3 y 10). Los pasos "Commit" de este plan significan "dejar los archivos listos y pedir autorización".
- No modificar `frontend/privacidad.html` ni ningún archivo de la app en este hito.
- Sin secretos, correos privados ni datos reales de ayuntamientos en los textos (regla 8).
- Correr las pruebas una por una: `node tests/<archivo>.test.mjs`, no con un glob.
- Roles: el ayuntamiento es el **responsable**; MT IT Services es el **encargado** y trata datos solo por instrucción del ayuntamiento.
- Plazos de derechos: acceso **5 días hábiles**; rectificación y cancelación **10 días hábiles**, sin costo para el titular.
- GPS crudo: conservado **180 días**, configurable; los resúmenes se conservan mientras dure el contrato.
- Compromiso de uso: no se venden datos, no se usan para publicidad, no se usan para entrenar sistemas propios sin permiso aparte y por escrito, y no se comparten salvo subencargados listados o por orden de autoridad competente.
- Subencargados actuales a listar: Supabase (base de datos y autenticación), Vercel (alojamiento web), Google (inicio de sesión opcional), Resend (correo transaccional).
- Todo dato pendiente de decisión del dueño o del abogado se escribe como `[[POR DEFINIR: motivo]]`. No inventar domicilio, correo ni plazos.
- Idioma de los textos: español de República Dominicana, tono claro, párrafos cortos.

## Review Focus

- Un archivo guardado en Windows con saltos CRLF o BOM debe dar la misma huella que con LF. Si no, la constancia de aceptación nunca coincidiría con el texto publicado.
- Un documento sin front matter o con el bloque mal cerrado debe fallar con un mensaje que nombre el archivo, no producir una huella silenciosa.
- Un documento con `estado: vigente` o `revisado` que aún contiene `[[POR DEFINIR: ...]]` debe ser rechazado.
- Editar un texto sin regenerar el manifiesto debe hacer fallar `--check`.
- Dos archivos con el mismo `id`, o un `id` distinto del nombre del archivo, deben ser rechazados.

---

### Task 1: Biblioteca de normalización, validación y huella

**Files:**
- Create: `scripts/legal-docs.mjs`
- Test: `tests/legal-docs.test.mjs`

**Interfaces:**
- Produces (exports de `scripts/legal-docs.mjs`):
  - `normalizeLegalText(raw: string): string` — quita BOM, convierte CRLF y CR a LF, aplica Unicode NFC, elimina espacios al final de cada línea y deja exactamente un salto de línea final.
  - `hashLegalDoc(raw: string): string` — SHA-256 en hexadecimal de `normalizeLegalText(raw)` codificado en UTF-8.
  - `parseLegalDoc(raw: string, file?: string): { meta: Record<string, string>, body: string }` — lee el bloque `---` inicial con líneas `clave: valor`. Lanza `Error` con mensaje que empieza por `front-matter-missing:` o `front-matter-unclosed:` seguido del nombre de archivo.
  - `findPlaceholders(body: string): string[]` — los motivos dentro de cada `[[POR DEFINIR: motivo]]`.
  - `validateLegalDoc(parsed, file: string): string[]` — lista de problemas; vacía si es válido.
  - `REQUIRED_META: string[]` = `['id','titulo','version','vigencia','estado','audiencia']`.
  - `ESTADOS: string[]` = `['borrador','revisado','vigente']`.

- [ ] **Step 1: Escribir las pruebas que fallan** en `tests/legal-docs.test.mjs`, con estos casos exactos:
  - `hashLegalDoc('a\r\nb  \r\n')`, `hashLegalDoc('﻿a\nb\n')` y `hashLegalDoc('a\nb')` son iguales entre sí.
  - `hashLegalDoc('a\nb') !== hashLegalDoc('a\nc')`.
  - `'é'` y `'é'` dan la misma huella (NFC).
  - `parseLegalDoc('sin bloque')` lanza `/front-matter-missing/`; `parseLegalDoc('---\nid: x\n', 'a.md')` lanza `/front-matter-unclosed:.*a\.md/`.
  - `parseLegalDoc('---\nid: x\nversion: 1.0\n---\ncuerpo')` devuelve `meta.id === 'x'`, `meta.version === '1.0'` y `body` que contiene `cuerpo`.
  - `findPlaceholders('uno [[POR DEFINIR: correo]] dos [[POR DEFINIR: domicilio]]')` devuelve `['correo','domicilio']`.
  - `validateLegalDoc` devuelve problemas para: falta de cualquier clave de `REQUIRED_META`; `version` que no cumple `/^\d+\.\d+$/`; `vigencia` que no cumple `/^\d{4}-\d{2}-\d{2}$/`; `estado` fuera de `ESTADOS`; `id` distinto del nombre de archivo sin `.md`; `estado: vigente` o `revisado` con placeholders. Devuelve `[]` para un documento `borrador` correcto con placeholders.

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `node tests/legal-docs.test.mjs`
Expected: FAIL con `Cannot find module` o error de import de `scripts/legal-docs.mjs`.

- [ ] **Step 3: Implementar las funciones de la sección Interfaces en `scripts/legal-docs.mjs`.** Sin dependencias externas. El cuerpo de `parseLegalDoc` ignora líneas vacías dentro del bloque y separa clave y valor en el primer `:`.

- [ ] **Step 4: Ejecutar y ver que pasa**

Run: `node tests/legal-docs.test.mjs`
Expected: PASS e imprime `legal-docs ok`.

- [ ] **Step 5: Dejar listo para commit** (`scripts/legal-docs.mjs`, `tests/legal-docs.test.mjs`) y pedir autorización antes de ejecutar `git commit`.

---

### Task 2: Manifiesto de huellas y comando de verificación

**Files:**
- Modify: `scripts/legal-docs.mjs`
- Create: `docs/legal/_PLANTILLA.md`
- Test: `tests/legal-manifest.test.mjs`

**Interfaces:**
- Consumes: `hashLegalDoc`, `parseLegalDoc`, `validateLegalDoc`, `findPlaceholders` de la Task 1.
- Produces:
  - `buildManifest(dir: string): Promise<{ documents: Array<{ id: string, titulo: string, version: string, vigencia: string, estado: string, archivo: string, sha256: string, pendientes: number }> }>` — lee todos los `*.md` de `dir` cuyo nombre no empiece por `_` ni sea `README.md`, ordenados por `id`. Lanza `Error` si algún documento tiene problemas de validación (mensaje con todos los problemas) o si hay `id` duplicados.
  - `checkManifest(dir: string, manifestPath: string): Promise<string[]>` — compara el manifiesto guardado con el recién calculado; devuelve problemas como `desactualizado: <id>`, `falta en manifiesto: <id>`, `sobra en manifiesto: <id>`.
  - CLI al ejecutar el archivo directamente: `node scripts/legal-docs.mjs --write` escribe `docs/legal/manifest.json` (JSON con 2 espacios y salto de línea final); `--check` imprime los problemas y sale con código 1 si hay alguno; `--pendientes` imprime una línea `<id>: <motivo>` por cada placeholder.

- [ ] **Step 1: Escribir las pruebas que fallan** en `tests/legal-manifest.test.mjs`, usando un directorio temporal creado con `fs.mkdtemp`:
  - Con dos documentos válidos, `buildManifest` devuelve 2 entradas ordenadas por `id`, con `sha256` de 64 caracteres y `pendientes` igual al número de placeholders.
  - Dos archivos con el mismo `id` en el front matter lanzan error que menciona `duplicado`.
  - Un archivo cuyo `id` no coincide con su nombre lanza error con el nombre del archivo.
  - Tras `--write` equivalente (escribir el manifiesto con `buildManifest`), `checkManifest` devuelve `[]`; tras cambiar una palabra de un documento devuelve `['desactualizado: <id>']`; tras añadir un documento nuevo devuelve `['falta en manifiesto: <id>']`.
  - Un archivo `_PLANTILLA.md` y un `README.md` en el directorio se ignoran.

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `node tests/legal-manifest.test.mjs`
Expected: FAIL porque `buildManifest` y `checkManifest` no existen.

- [ ] **Step 3: Implementar `buildManifest`, `checkManifest` y el CLI en `scripts/legal-docs.mjs`.** Detectar ejecución directa con `import.meta.url === pathToFileURL(process.argv[1]).href`. Crear `docs/legal/_PLANTILLA.md` con el front matter de las seis claves de `REQUIRED_META`, `estado: borrador`, y un cuerpo con una línea de ejemplo de `[[POR DEFINIR: motivo]]`.

- [ ] **Step 4: Ejecutar y ver que pasa**

Run: `node tests/legal-manifest.test.mjs`
Expected: PASS e imprime `legal-manifest ok`.

- [ ] **Step 5: Dejar listo para commit** y pedir autorización.

---

### Task 3: Documentos que acepta el ayuntamiento (contrato, acuerdo de datos, términos)

**Files:**
- Create: `docs/legal/contrato-servicio.md`, `docs/legal/acuerdo-tratamiento-datos.md`, `docs/legal/terminos-uso.md`
- Modify: `scripts/legal-docs.mjs` (exportar `REQUIRED_HEADINGS: Record<string, string[]>` con las tres primeras entradas)
- Test: `tests/legal-docs-content.test.mjs`

**Interfaces:**
- Consumes: `parseLegalDoc`, `validateLegalDoc`, `REQUIRED_HEADINGS`.
- Produces: `REQUIRED_HEADINGS` con estas claves y encabezados `##` obligatorios:
  - `contrato-servicio`: `Objeto`, `Licencia y precio por camión`, `Vigencia y terminación`, `Soporte`, `Confidencialidad`, `Propiedad de los datos`, `Ley aplicable`.
  - `acuerdo-tratamiento-datos`: `Partes y roles`, `Finalidades`, `Datos tratados`, `Personas afectadas`, `Medidas de seguridad`, `Subencargados`, `Retención y borrado`, `Derechos de los titulares`, `Incidentes`, `Auditoría`, `Transferencias internacionales`.
  - `terminos-uso`: `Cuentas y roles`, `Uso aceptable`, `Responsabilidad del ayuntamiento`, `Datos demo y de prueba`, `Disponibilidad`.

- [ ] **Step 1: Escribir `tests/legal-docs-content.test.mjs`** que, para cada clave de `REQUIRED_HEADINGS` cuyo archivo exista en `docs/legal/`, comprueba: `validateLegalDoc` devuelve `[]`; cada encabezado obligatorio aparece como línea `## <encabezado>`; `estado` es `borrador`. Además, para `acuerdo-tratamiento-datos` comprueba que el cuerpo contiene `responsable`, `encargado`, `Supabase`, `Vercel`, `Google`, `Resend`, `180 días`, `5 días hábiles` y `10 días hábiles`, y la frase `entrenar`. Para `contrato-servicio` comprueba que contiene `por camión`. Para `terminos-uso` comprueba que contiene `prueba`.

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `node tests/legal-docs-content.test.mjs`
Expected: FAIL porque los archivos aún no existen. Para que la prueba falle y no pase en vacío, debe exigir que existan los tres archivos de esta task.

- [ ] **Step 3: Redactar los tres borradores** con `estado: borrador`, `version: 0.1`, `vigencia` igual a la fecha de redacción y `audiencia: representante legal del ayuntamiento` (en `terminos-uso`: `administrador del ayuntamiento`). Usar los valores de Global Constraints. Cada dato que el spec deja abierto va como `[[POR DEFINIR: ...]]`: domicilio y datos legales de MT IT Services, correo de contacto de privacidad, plazo de devolución o borrado al terminar el contrato (punto de partida propuesto: 90 días, a validar), plazo de aviso de incidentes, limitación de responsabilidad, precio por camión, ley y jurisdicción aplicables, región de alojamiento de los datos.

- [ ] **Step 4: Ejecutar y ver que pasa**

Run: `node tests/legal-docs-content.test.mjs`
Expected: PASS e imprime `legal-docs-content ok`.

- [ ] **Step 5: Dejar listo para commit** y pedir autorización.

---

### Task 4: Política de privacidad pública

**Files:**
- Create: `docs/legal/politica-privacidad.md`
- Modify: `scripts/legal-docs.mjs` (añadir entrada a `REQUIRED_HEADINGS`), `tests/legal-docs-content.test.mjs`

**Interfaces:**
- Consumes: `REQUIRED_HEADINGS`.
- Produces: entrada `politica-privacidad` con encabezados `Quién es responsable y quién encargado`, `Datos que se tratan`, `Para qué se usan`, `Con quién se comparten`, `Ubicación en segundo plano`, `Qué ve el público`, `Conservación`, `Derechos y plazos`, `Seguridad`, `Menores`, `Cambios`, `Contacto`.

- [ ] **Step 1: Añadir a la prueba de contenido** las comprobaciones para `politica-privacidad`: el cuerpo contiene `Resend`, `180 días`, `5 días hábiles`, `10 días hábiles`, `encargado`, `cookies` y la frase `no usa cookies de seguimiento`; contiene los cinco tipos de dato de la política actual (`Ubicación precisa`, `Correo electrónico`, `Identificador del dispositivo`, `Nivel de batería`, `litros de combustible` o `galones de combustible`); el campo `audiencia` es `público`.

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `node tests/legal-docs-content.test.mjs`
Expected: FAIL porque `politica-privacidad.md` no existe.

- [ ] **Step 3: Redactar `docs/legal/politica-privacidad.md`** partiendo del contenido de `frontend/privacidad.html` (versión del 19 de octubre de 2026): conservar todo hecho vigente y aplicar estos cambios: separar responsable (ayuntamiento) y encargado (MT IT Services), nombrar los cuatro subencargados con su función, añadir los plazos de derechos, sustituir "plazo razonable" por reglas concretas (GPS crudo 180 días, devolución o borrado `[[POR DEFINIR: plazo]]`), declarar que no se usan cookies de seguimiento ni publicidad y que solo se guardan preferencias locales del navegador, y usar el contacto `[[POR DEFINIR: correo de soporte y privacidad]]`. El combustible se describe en galones, según la decisión vigente del producto.

- [ ] **Step 4: Ejecutar y ver que pasa**

Run: `node tests/legal-docs-content.test.mjs`
Expected: PASS.

- [ ] **Step 5: Dejar listo para commit** y pedir autorización.

---

### Task 5: Avisos al conductor y al ciudadano

**Files:**
- Create: `docs/legal/aviso-conductor.md`, `docs/legal/aviso-mapa-publico.md`
- Modify: `scripts/legal-docs.mjs`, `tests/legal-docs-content.test.mjs`

**Interfaces:**
- Produces: entradas en `REQUIRED_HEADINGS`:
  - `aviso-conductor`: `Qué se registra`, `Cuándo empieza y termina`, `Quién lo ve`, `Cuánto tiempo se guarda`, `Tus derechos`, `Contacto`.
  - `aviso-mapa-publico`: `Qué muestra`, `Qué no muestra`, `Cuándo aparece un camión`, `Contacto`.

- [ ] **Step 1: Añadir a la prueba de contenido:** `aviso-conductor` contiene `ruta iniciada`, `notificación`, `180 días` y `ayuntamiento`, tiene un máximo de 350 palabras (debe leerse en una pantalla) y `audiencia: conductor`. `aviso-mapa-publico` contiene `nombres`, `placas` y `consumo` dentro de la sección `Qué no muestra`, y `audiencia: público`.

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `node tests/legal-docs-content.test.mjs`
Expected: FAIL por archivos inexistentes.

- [ ] **Step 3: Redactar ambos avisos** con frases cortas. El del conductor repite lo ya declarado en `docs/play-store/02-ubicacion-en-segundo-plano.md` (leerlo primero y no contradecirlo): solo durante una ruta iniciada por el conductor, con notificación permanente, y el permiso se puede retirar desde los ajustes de Android. El del mapa público dice que se ve la posición aproximada del camión y la ruta del día, solo con corrida activa, y nunca nombres, placas ni consumo.

- [ ] **Step 4: Ejecutar y ver que pasa**

Run: `node tests/legal-docs-content.test.mjs`
Expected: PASS.

- [ ] **Step 5: Dejar listo para commit** y pedir autorización.

---

### Task 6: Procedimientos internos, manifiesto y entrega al abogado

**Files:**
- Create: `docs/legal/procedimientos-internos.md`, `docs/legal/README.md`, `docs/legal/manifest.json` (generado)
- Modify: `scripts/legal-docs.mjs`, `tests/legal-docs-content.test.mjs`

**Interfaces:**
- Produces: entrada `procedimientos-internos` con encabezados `Inventario de datos`, `Subencargados`, `Solicitud de derechos`, `Incidentes de seguridad`, `Manual de seguridad`.

- [ ] **Step 1: Añadir a la prueba de contenido** las comprobaciones de `procedimientos-internos` (`audiencia: interno`; el inventario es una tabla con las columnas `Dato`, `Finalidad`, `Dónde se guarda`, `Retención`) y una comprobación final: `checkManifest('docs/legal', 'docs/legal/manifest.json')` devuelve `[]`, y existen siete documentos en el manifiesto.

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `node tests/legal-docs-content.test.mjs`
Expected: FAIL por `procedimientos-internos.md` y `manifest.json` inexistentes.

- [ ] **Step 3: Redactar `procedimientos-internos.md`.** El inventario parte de los datos de `docs/play-store/01-seguridad-de-los-datos.md` y de la tabla de la política actual. El procedimiento de derechos explica que SmartWaste reenvía la solicitud al ayuntamiento y colabora con la respuesta dentro de los plazos de 5 y 10 días hábiles. Escribir `docs/legal/README.md` explicando las tres reglas: un texto por archivo, la huella sale del manifiesto, y un documento no pasa de `borrador` mientras tenga `[[POR DEFINIR]]`. Generar el manifiesto con `node scripts/legal-docs.mjs --write`.

- [ ] **Step 4: Verificar todo**

Run: `node tests/legal-docs.test.mjs && node tests/legal-manifest.test.mjs && node tests/legal-docs-content.test.mjs && node scripts/legal-docs.mjs --check`
Expected: las tres pruebas imprimen `ok` y `--check` sale con código 0 sin mensajes.

Run: `for f in tests/*.test.mjs; do node "$f" || echo "FALLA $f"; done`
Expected: ninguna línea `FALLA`. Las dos pruebas que requieren Supabase local pueden saltarse, igual que en CI.

- [ ] **Step 5: Entregar la lista de pendientes.** Ejecutar `node scripts/legal-docs.mjs --pendientes` y pasársela al Project Owner agrupada por quién decide (dueño o abogado). Dejar los archivos listos y pedir autorización para commit, push y PR; no hacer merge.
