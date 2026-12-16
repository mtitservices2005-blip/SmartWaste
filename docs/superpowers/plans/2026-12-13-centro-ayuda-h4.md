# Centro de ayuda v1 (H4) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publicar `/ayuda` (secciones 1, 2, 3, 6 y 9) con buscador en el navegador, y una ayuda del conductor que funcione sin internet dentro del APK.

**Architecture:** Artículos en Markdown (`docs/ayuda/*.md`, front matter) → un generador sin dependencias nuevas produce HTML estático, índice de búsqueda y un script de búsqueda. El mismo generador corre en el build de Vercel (todo, a `dist/ayuda/`) y en el build del APK (solo artículos de audiencia `conductor`/`todos` de la sección 6, a `mobile/www/ayuda/`, con enlaces solo relativos). Nada generado se versiona.

**Tech Stack:** Node ESM sin dependencias nuevas, pruebas con `node:assert/strict` (`node tests/<archivo>.test.mjs`), Vercel rewrites, Capacitor (`mobile/scripts/build-web.mjs`).

**Spec:** Documento aprobado "SmartWaste · Centro de ayuda, privacidad y constancia de aceptación" (https://claude.ai/artifact/NqUiBgLxcAs5z8RMpCBCez), Parte A y fila H4 de la tabla de hitos. Reglas del repo: `CLAUDE.md` (rama propia, sin merge, regla 10: no commit/push/PR sin autorización) y `docs/UX_COPY_GUIDE.md` (estilo de textos).

## Global Constraints

- Sin analítica, sin cookies, sin scripts ni fuentes de terceros; el buscador no envía nada a ningún servidor.
- Estilo visual igual a `frontend/privacidad.html` (tema claro y oscuro con `prefers-color-scheme`).
- Español claro y directo según `docs/UX_COPY_GUIDE.md`; sin jerga técnica en los artículos.
- Cada artículo tiene front matter con `id` (igual al nombre del archivo sin `.md`), `titulo`, `seccion` (1 a 10), `audiencia` (`todos`, `administrador`, `despachador`, `conductor`), `lectura` (minutos, entero), `version_app`, `actualizado` (AAAA-MM-DD) y termina con el bloque "¿Sigues con el problema?" generado, no escrito a mano.
- Contacto de soporte: `docs/ayuda/_config.json` con `soporte.email` (valor inicial `mtitservices2005@gmail.com`, el que ya publica `privacidad.html`). El enlace usa asunto prellenado `Ayuda SmartWaste: <titulo>` y no adjunta datos.
- Los artículos solo describen lo que la app hace hoy; lo que no existe todavía se omite (no se inventan pantallas). Cada artículo cita en su ledger de ejecución el archivo del repo que lo respalda.
- Marcador `*` del mapa de contenido (Chequeo del camión, Peso y destino, Cobro automático, Reportes de Saibot) = función no disponible aún: no se escribe artículo.
- No se modifica `CLAUDE.md`, `AGENTS.md` ni `frontend/privacidad.html`; no se toca MTIT-OS.
- Combustible en "galones".

## Review Focus

1. Markdown con HTML o `<script>` y enlaces `javascript:` se escapan o rechazan (Task 1).
2. Búsqueda sin tildes ni mayúsculas ("contrasena" encuentra "contraseña"), consulta vacía y caracteres especiales (`(`, `*`, `\`) no rompen nada (Task 2).
3. Slug duplicado, front matter incompleto o enlace interno a un artículo que no existe hacen fallar el build con el nombre del archivo (Task 2).
4. El paquete del APK no contiene artículos de administrador y ningún `href`/`src` apunta a `http(s)://` ni a `/` absoluto, salvo `mailto:` (Task 3).
5. Archivos `.md` con CRLF o BOM (el repo se usa en Windows) generan el mismo HTML que con LF (Task 1).

---

### Task 1: Biblioteca de artículos (`scripts/ayuda-lib.mjs`)

**Files:**
- Create: `scripts/ayuda-lib.mjs`
- Test: `tests/ayuda-lib.test.mjs`

**Interfaces:**
- Produces:
  - `normalizeText(raw: string): string` — quita BOM, CRLF→LF, NFC.
  - `parseArticle(raw: string, file: string): { meta: Record<string,string>, body: string }` — lanza `Error('front-matter-missing: <file>')` o `Error('front-matter-unclosed: <file>')`.
  - `validateArticle(parsed, file: string): string[]` — lista de problemas (vacía = válido): claves obligatorias, `id` ≠ nombre de archivo, `seccion` fuera de 1..10, `audiencia` fuera de la lista, `lectura` no entera, `actualizado` sin formato AAAA-MM-DD.
  - `markdownToHtml(md: string): string` — subconjunto: `##`/`###`, párrafos, listas `-` y `1.`, tablas con `|`, `**negrita**`, `` `código` ``, `[texto](destino)`. Todo texto se escapa; destinos permitidos: `https://`, `mailto:`, `#ancla` y `./otro-articulo` (relativo); cualquier otro (`javascript:`, `data:`) lanza `Error('enlace-no-permitido: <destino>')`.
  - `searchNormalize(s: string): string` — minúsculas, sin tildes (NFD y quitar marcas), espacios colapsados.

- [ ] **Step 1: Escribir `tests/ayuda-lib.test.mjs` (falla)** con estas aserciones: `parseArticle` con front matter válido devuelve `meta.titulo` y `body`; texto sin `---` inicial lanza `front-matter-missing: a.md`; sin cierre lanza `front-matter-unclosed: a.md`; `validateArticle` reporta cada problema listado arriba (un caso por problema); `markdownToHtml('<script>x</script>')` no contiene `<script`; `markdownToHtml('[x](javascript:alert(1))')` lanza `enlace-no-permitido`; `markdownToHtml('[x](./otro)')` produce `href="./otro.html"`; una tabla de 2 columnas produce `<table>` con `<th>`; BOM+CRLF y LF dan el mismo `markdownToHtml`; `searchNormalize('Contraseña  OLVIDADA')` es `'contrasena olvidada'`.
- [ ] **Step 2: Ejecutar** `node tests/ayuda-lib.test.mjs`. Expected: falla con "Cannot find module" o error de importación de `../scripts/ayuda-lib.mjs`.
- [ ] **Step 3: Implementar** las cinco funciones en `scripts/ayuda-lib.mjs`, sin dependencias; el front matter es `clave: valor` por línea entre dos líneas `---`.
- [ ] **Step 4: Ejecutar** `node tests/ayuda-lib.test.mjs`. Expected: imprime `ayuda-lib ok`.
- [ ] **Step 5: Commit** (solo con autorización del Project Owner, CLAUDE.md regla 10): `git add scripts/ayuda-lib.mjs tests/ayuda-lib.test.mjs && git commit -m "feat(ayuda): biblioteca de artículos y Markdown seguro"`

### Task 2: Generador del sitio (`scripts/build-ayuda.mjs`)

**Files:**
- Create: `scripts/build-ayuda.mjs`, `docs/ayuda/_config.json`, `docs/ayuda/README.md`
- Test: `tests/ayuda-build.test.mjs`

**Interfaces:**
- Consumes: todas las funciones de la Task 1.
- Produces:
  - `buildAyuda({ srcDir: string, outDir: string, audiences?: string[], offline?: boolean }): { articles: string[] }` — lee `srcDir/*.md` (ignora los que empiezan con `_`), valida todo (acumula problemas y lanza un solo `Error` con una línea por problema, cada una con el nombre de archivo), filtra por `audiences` si se da, escribe `outDir/index.html`, `outDir/<id>.html`, y si no es `offline`: `outDir/search-index.json` (`[{id,titulo,seccion,texto}]` con `texto` ya pasado por `searchNormalize`) y `outDir/ayuda.js`. Con `offline: true` se escribe el mismo buscador pero el índice va incrustado en `ayuda.js` (no se hace `fetch`).
  - Cada página: `<html lang="es">`, mismo CSS que `privacidad.html`, enlace "Volver al centro de ayuda", al final el bloque "¿Sigues con el problema?" con `mailto:` prellenado. El índice lista todas las secciones y artículos como HTML plano (funciona sin JavaScript); el buscador es una mejora que filtra esa lista.
  - `ayuda.js` expone `searchArticles(index, query): string[]` (ids ordenados por coincidencia en título primero), con `query` normalizado con la misma lógica que `searchNormalize`; consulta vacía devuelve todos.

- [ ] **Step 1: Escribir `tests/ayuda-build.test.mjs` (falla)** usando un directorio temporal con 3 artículos de ejemplo: genera `index.html` y un `.html` por artículo; el índice sin JS contiene los tres títulos; slug/`id` distinto del archivo, front matter incompleto y enlace `./no-existe` fallan con el nombre del archivo en el mensaje y con todos los problemas juntos; `audiences:['conductor','todos']` excluye el de `administrador`; con `offline:true` no existe `search-index.json`, ningún `href`/`src` empieza con `http` ni `/`, y `ayuda.js` contiene el índice; `searchArticles` sobre el índice: `'contrasena'` encuentra el artículo "Elegir contraseña", `''` devuelve todos, `'(*\\'` devuelve `[]` sin lanzar; el HTML generado no contiene `analytics`, `gtag` ni `<script src="http`.
- [ ] **Step 2: Ejecutar** `node tests/ayuda-build.test.mjs`. Expected: falla por módulo `../scripts/build-ayuda.mjs` inexistente.
- [ ] **Step 3: Implementar** `buildAyuda` y la plantilla; `ayuda.js` se escribe como texto fijo dentro del generador (sin `eval`, sin `innerHTML` con datos: usa `textContent` y `hidden`). `_config.json` define `soporte.email`. `README.md` documenta el formato, la regla de mantenimiento ("ningún hito se cierra sin su artículo nuevo o actualizado") y cómo probar.
- [ ] **Step 4: Ejecutar** `node tests/ayuda-build.test.mjs` y `node tests/ayuda-lib.test.mjs`. Expected: `ayuda-build ok` y `ayuda-lib ok`.
- [ ] **Step 5: Commit** (con autorización): `git add scripts/build-ayuda.mjs docs/ayuda/_config.json docs/ayuda/README.md tests/ayuda-build.test.mjs && git commit -m "feat(ayuda): generador del centro de ayuda con buscador"`

### Task 3: Conexión con Vercel y con el APK

**Files:**
- Modify: `scripts/build-frontend-config.mjs` (llamar a `buildAyuda({srcDir:'docs/ayuda', outDir:'dist/ayuda'})` después de copiar `frontend/`), `vercel.json` (rewrites `/ayuda` → `/ayuda/index.html` y `/ayuda/:slug` → `/ayuda/:slug.html`), `mobile/scripts/build-web.mjs` (generar `www/ayuda/` con `audiences:['conductor','todos']`, `offline:true`, y solo artículos de `seccion` 6), `.gitignore` solo si `mobile/www/` no estuviera ya ignorado (verificar con `git check-ignore`).
- Test: `tests/ayuda-wiring.test.mjs`

**Interfaces:**
- Consumes: `buildAyuda` (Task 2).
- Produces: `buildAyuda` acepta además `sections?: number[]` (filtro por `seccion`), añadido en esta tarea con su prueba.

- [ ] **Step 1: Escribir `tests/ayuda-wiring.test.mjs` (falla)**: `vercel.json` contiene los dos rewrites; `build-frontend-config.mjs` y `mobile/scripts/build-web.mjs` importan `build-ayuda.mjs` (aserción de texto); ejecutar `buildAyuda` sobre `docs/ayuda` real hacia un directorio temporal con `audiences:['conductor','todos'], sections:[6], offline:true` produce solo artículos de la sección 6 y ningún `href`/`src` apunta a `http`, `/` ni a artículos de otra sección (Review Focus 4); `sections` filtra en una prueba con fixtures.
- [ ] **Step 2: Ejecutar** `node tests/ayuda-wiring.test.mjs`. Expected: falla (rewrites y llamadas ausentes).
- [ ] **Step 3: Implementar** `sections` en `buildAyuda` y las tres conexiones. El build de Vercel no debe fallar si `docs/ayuda` aún no existe en un checkout viejo: si falta el directorio, omite con una advertencia.
- [ ] **Step 4: Ejecutar** `node tests/ayuda-wiring.test.mjs`, `node tests/ayuda-build.test.mjs`, y `node scripts/build-frontend-config.mjs` seguido de `ls dist/ayuda`. Expected: `ayuda-wiring ok`, `ayuda-build ok`, y `dist/ayuda/index.html` existe. Confirmar que `git --no-optional-locks status --short` no lista `dist/` ni `mobile/www/`.
- [ ] **Step 5: Commit** (con autorización): `git add scripts vercel.json tests/ayuda-wiring.test.mjs && git commit -m "feat(ayuda): publicar /ayuda en Vercel y empaquetar ayuda del conductor en el APK"`

### Task 4: Contenido sección 1 (Empezar) y sección 2 (Primeros pasos)

**Files:**
- Create: `docs/ayuda/que-es-smartwaste.md`, `docs/ayuda/primera-vez.md`, `docs/ayuda/contrasena-o-google.md`, `docs/ayuda/roles-y-permisos.md` (sección 1, audiencia `todos`); `docs/ayuda/datos-del-ayuntamiento.md`, `docs/ayuda/aceptar-terminos.md`, `docs/ayuda/lista-primeros-pasos.md`, `docs/ayuda/registrar-camiones-y-conductores.md` (sección 2, audiencia `administrador`)
- Test: `tests/ayuda-contenido.test.mjs`

**Interfaces:**
- Consumes: `buildAyuda`, `validateArticle` (Tasks 1-2).
- Produces: la prueba `tests/ayuda-contenido.test.mjs` define `REQUIRED` = mapa `id → { seccion, audiencia }`; las Tasks 5 y 6 añaden sus ids a esa lista.

- [ ] **Step 1: Escribir `tests/ayuda-contenido.test.mjs` (falla)**: para cada id de `REQUIRED` existe `docs/ayuda/<id>.md`, valida sin problemas, su `seccion` y `audiencia` coinciden, mide entre 80 y 450 palabras, no contiene `[[POR DEFINIR` ni la palabra "demo" fuera de una nota explícita, y `buildAyuda` de todo `docs/ayuda` hacia un directorio temporal no lanza.
- [ ] **Step 2: Ejecutar** `node tests/ayuda-contenido.test.mjs`. Expected: falla con "no existe docs/ayuda/que-es-smartwaste.md".
- [ ] **Step 3: Redactar los 8 artículos** verificando cada afirmación contra el código y la documentación del repo: roles y permisos contra `docs/ROLE_PERMISSION_MATRIX.md`, inicio de sesión contra `docs/FRONTEND_LOGIN_SETUP.md` y `frontend/auth-gate.js`, camiones y conductores contra `frontend/app.js` y `docs/MUNICIPAL_OPERATIONS.md`. "Aceptar los términos" explica que hoy el contrato firmado es la constancia y que la pantalla de aceptación llega con un hito posterior (H3); no la describe como existente. Cada artículo: pasos numerados cortos, qué verá la persona en pantalla con los textos exactos de los botones, y una nota si algo depende del rol.
- [ ] **Step 4: Ejecutar** `node tests/ayuda-contenido.test.mjs`. Expected: `ayuda-contenido ok`.
- [ ] **Step 5: Commit** (con autorización): `git add docs/ayuda tests/ayuda-contenido.test.mjs && git commit -m "docs(ayuda): artículos de Empezar y Primeros pasos"`

### Task 5: Contenido sección 3 (Rutas y corridas) y sección 9 (Problemas frecuentes)

**Files:**
- Create (sección 3, audiencia `administrador`, el artículo "Ver las corridas en vivo" es `despachador`): `docs/ayuda/crear-y-dibujar-una-ruta.md`, `docs/ayuda/hora-de-inicio-y-repeticion.md`, `docs/ayuda/asignar-camion-y-conductor.md`, `docs/ayuda/ver-corridas-en-vivo.md`, `docs/ayuda/marcar-corrida-de-prueba.md`; (sección 9, audiencia `todos`) `docs/ayuda/no-puedo-entrar.md`, `docs/ayuda/no-veo-mi-ruta.md`, `docs/ayuda/camion-no-se-mueve-en-el-mapa.md`, `docs/ayuda/la-app-se-cierra.md`, `docs/ayuda/datos-que-parecen-incorrectos.md`
- Modify: `tests/ayuda-contenido.test.mjs` (añadir los 10 ids a `REQUIRED`)

**Interfaces:**
- Consumes: `REQUIRED` (Task 4).

- [ ] **Step 1: Añadir los 10 ids a `REQUIRED` en `tests/ayuda-contenido.test.mjs` (falla)**.
- [ ] **Step 2: Ejecutar** `node tests/ayuda-contenido.test.mjs`. Expected: falla con "no existe docs/ayuda/crear-y-dibujar-una-ruta.md".
- [ ] **Step 3: Redactar los 10 artículos** verificados contra `frontend/app.js` (rutas, corridas, "es prueba"), `docs/GPS_ARCHITECTURE.md`, `docs/FLEET_RETENTION.md` y `docs/UX_COPY_GUIDE.md`. Los de la sección 9 siguen el formato síntoma → causas probables en orden → qué hacer → cuándo escribir a soporte; "El camión no se mueve" explica los motivos reales que existen en el sistema (sin señal, app cerrada, ruta no iniciada, permiso retirado) y que el mapa público no muestra camiones sin corrida activa, solo si el código lo confirma.
- [ ] **Step 4: Ejecutar** `node tests/ayuda-contenido.test.mjs`. Expected: `ayuda-contenido ok`.
- [ ] **Step 5: Commit** (con autorización): `git add docs/ayuda tests/ayuda-contenido.test.mjs && git commit -m "docs(ayuda): artículos de Rutas y corridas y Problemas frecuentes"`

### Task 6: Contenido sección 6 (App del conductor) y acceso desde la app

**Files:**
- Create (sección 6, audiencia `conductor`, máximo 250 palabras cada uno): `docs/ayuda/instalar-el-apk.md`, `docs/ayuda/iniciar-y-terminar-ruta.md`, `docs/ayuda/que-se-envia-y-cuando.md`, `docs/ayuda/trabajar-sin-internet.md`, `docs/ayuda/registrar-combustible.md`
- Modify: `frontend/driver-app.js` (un enlace "Ayuda" visible en la pantalla de inicio de sesión y en la pantalla principal del conductor, dentro de `render()`; apunta a `./ayuda/index.html` y solo se muestra cuando `window.SMARTWASTE_DRIVER_APP` es verdadero), `tests/ayuda-contenido.test.mjs`
- Test: `tests/ayuda-driver-link.test.mjs`

**Interfaces:**
- Consumes: `REQUIRED` (Task 4); en `driver-app.js`, la función `render()` que escribe `root.innerHTML`.

- [ ] **Step 1: Escribir `tests/ayuda-driver-link.test.mjs` y ampliar `REQUIRED` (falla)**: el texto de `frontend/driver-app.js` contiene `href="./ayuda/index.html"` con la etiqueta "Ayuda" en ambas pantallas y dentro de una condición sobre `SMARTWASTE_DRIVER_APP`; los cinco artículos nuevos existen con `audiencia: conductor` y la prueba de contenido los incluye; `que-se-envia-y-cuando.md` menciona "solo durante una ruta iniciada por el conductor" y la notificación "SmartWaste está registrando tu recorrido" (coherente con `docs/play-store/02-ubicacion-en-segundo-plano.md`).
- [ ] **Step 2: Ejecutar** `node tests/ayuda-driver-link.test.mjs`. Expected: falla (enlace ausente).
- [ ] **Step 3: Redactar los 5 artículos y añadir el enlace** en `driver-app.js` con el mismo estilo de los botones existentes. "Trabajar sin internet" se redacta contra `docs/DRIVER_APP_INSTALL.md` y `tests/driver-action-queue.test.mjs` (qué se guarda y qué no); si algo no está verificado en el código, se omite.
- [ ] **Step 4: Ejecutar** `node tests/ayuda-driver-link.test.mjs`, `node tests/ayuda-contenido.test.mjs`, `node tests/ayuda-wiring.test.mjs`. Expected: los tres imprimen `ok`. Luego los tests existentes del conductor: `node tests/driver-action-queue.test.mjs` y cualquier `tests/*driver*.test.mjs`, uno por uno. Expected: igual que antes del cambio (anotar los que ya fallaban en `main`).
- [ ] **Step 5: Commit** (con autorización): `git add docs/ayuda frontend/driver-app.js tests && git commit -m "feat(ayuda): ayuda del conductor sin internet y acceso desde la app"`

### Task 7: Verificación final del hito

**Files:**
- Modify: `docs/ayuda/README.md` (regla de mantenimiento y lista de aceptación del hito)

- [ ] **Step 1: Ejecutar todas las pruebas nuevas** (`ayuda-lib`, `ayuda-build`, `ayuda-wiring`, `ayuda-contenido`, `ayuda-driver-link`) y `node scripts/build-frontend-config.mjs`. Expected: cinco `ok` y `dist/ayuda/` con `index.html`, un `.html` por artículo (23), `search-index.json` y `ayuda.js`.
- [ ] **Step 2: Revisión visual**: abrir `dist/ayuda/index.html` y un artículo en el navegador integrado en tema claro y oscuro, y comprobar que el buscador filtra; abrir `dist/ayuda/` con JavaScript desactivado y comprobar que el índice se lista completo.
- [ ] **Step 3: Ejecutar la suite completa** uno por uno (`node tests/<archivo>.test.mjs`) y listar los fallos; deben ser los mismos que en `main` (falta de base de datos local, `sw112`, `sw116`).
- [ ] **Step 4: Dejar en `docs/ayuda/README.md`** la propuesta de línea para la lista de cierre de hitos ("artículo de ayuda nuevo o actualizado"), sin tocar `CLAUDE.md` (el Project Owner decide).
- [ ] **Step 5: Commit** (con autorización): `git add docs/ayuda/README.md && git commit -m "docs(ayuda): regla de mantenimiento del centro de ayuda"`
