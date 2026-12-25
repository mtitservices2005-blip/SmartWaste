# Pantalla de aceptación legal (H3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** El administrador de un ayuntamiento no ve datos hasta aceptar el acuerdo de tratamiento y los términos vigentes; cada aceptación queda en un registro solo-inserción, con huella del texto exacto y cadena de huellas.

**Architecture:** Módulo puro `shared/legal-acceptance.js` (huellas, cadena, validación, decisión de "falta aceptar") usado por una Edge Function que escribe el registro con la hora del servidor, y por una pantalla bloqueante en `frontend/`. Tabla `legal_acceptances` de solo inserción con RLS por municipio. Apagado por configuración (`SMARTWASTE_LEGAL_ACCEPTANCE`) hasta que H2 cierre los textos.

**Tech Stack:** JS ESM sin dependencias, Supabase (Postgres + Edge Functions en Deno), pruebas `node tests/<archivo>.test.mjs`.

**Spec:** Parte D del documento "SmartWaste · Centro de ayuda, privacidad y constancia de aceptación" (Claude Doc b0d4b093-f59f-4038-8083-5a8bd6ec40c7) y `docs/legal/manifest.json` (H1).

## Global Constraints

- Reglas de `CLAUDE.md`: rama propia, sin merge, sin tocar MTIT-OS, sin secretos, `service_role` solo dentro de la Edge Function, etiqueta "Datos demo · no producción" intacta, detenerse antes de commit/push/PR sin autorización.
- Firmante: el administrador del ayuntamiento; documentos obligatorios: `acuerdo-tratamiento-datos` y `terminos-uso`.
- Texto de la declaración, exacto: "Tengo facultad para obligar al Ayuntamiento y acepto estos documentos".
- Los textos de `docs/legal/` son plantillas. Los datos propios de cada ayuntamiento (solo: nombre oficial, domicilio, representante legal y cargo, contacto del responsable) se insertan con marcadores `{{ayuntamiento.campo}}` de una lista cerrada, con el texto escapado. Se guardan dos huellas SHA-256 hex en minúsculas: la de la plantilla (la de `manifest.json`) y la del texto ya generado que vio el firmante. Los datos de MT IT Services (razón social, RNC, soporte), los plazos y las decisiones legales NO salen de formularios: siguen en H2, son iguales para todos los ayuntamientos.
- La tabla solo admite INSERT: ningún rol de la app tiene UPDATE ni DELETE.
- Fecha y hora las pone el servidor; el navegador no envía ninguna.
- Apagado por defecto: sin `SMARTWASTE_LEGAL_ACCEPTANCE = true` la pantalla no aparece.
- Español claro, botones y errores según `docs/UX_COPY_GUIDE.md`. No se menciona la palabra "demo" en textos al usuario salvo la etiqueta existente.

## Review Focus

1. Dos aceptaciones simultáneas del mismo ayuntamiento no rompen la cadena ni duplican el eslabón.
2. Un texto que cambió entre que se mostró y que se envía se rechaza (huella distinta a la vigente).
3. Un administrador de otro municipio, un conductor o un usuario sin sesión no pueden aceptar ni leer aceptaciones ajenas.
4. Nombre o cargo vacío, solo espacios, o con HTML se rechazan o se guardan escapados; no hay inyección en el PDF/pantalla.
5. Si la reautenticación falla o expira, no se guarda nada y el usuario puede reintentar sin perder lo escrito.

---

### Task 0: Generación del documento con los datos del ayuntamiento

**Files:**
- Create: `shared/legal-render.js`
- Modify: `docs/legal/*.md` (solo reemplazar los `[[POR DEFINIR: nombre oficial…]]`, representante y contacto del ayuntamiento por marcadores `{{ayuntamiento.campo}}`), `docs/legal/manifest.json` (regenerar huellas)
- Test: `tests/legal-render.test.mjs`

**Interfaces:**
- Produces: `LEGAL_FIELDS: ['nombre_oficial','domicilio','representante_nombre','representante_cargo','contacto_responsable']`; `renderLegalDocument(templateText: string, data: Record<string,string>): { text: string, missing: string[] }` (reemplaza solo marcadores de la lista cerrada; un dato faltante queda en `missing` y bloquea la aceptación; cualquier `{{otro}}` es error).

- [ ] **Step 1: Write the failing test**: reemplaza los 5 campos; `missing` lista los vacíos; rechaza `{{ayuntamiento.__proto__}}` y marcadores desconocidos; el dato con `<script>` o con `{{x}}` queda como texto literal y no se vuelve a interpretar; misma entrada da la misma salida byte a byte.
- [ ] **Step 2: Run** `node tests/legal-render.test.mjs` — Expected: FAIL.
- [ ] **Step 3: Implement** `renderLegalDocument` con una sola pasada de reemplazo y sin evaluar nada.
- [ ] **Step 4: Run** — Expected: `legal-render ok`.
- [ ] **Step 5:** El formulario "Solicitar acceso" y "Configuración → Datos del ayuntamiento" ya tienen nombre, dirección y firmantes; añadir `representante_nombre`, `representante_cargo` y `contacto_responsable` a Datos del ayuntamiento, sin cédula (minimización), con su prueba.

### Task 1: Módulo puro de huellas, cadena y decisión

**Files:**
- Create: `shared/legal-acceptance.js`
- Test: `tests/legal-acceptance.test.mjs`

**Interfaces:**
- Consumes: Task 0 (`renderLegalDocument`). Produces: `sha256Hex(text: string): Promise<string>`; `canonicalRecord(rec): string` (campos en orden fijo, separados por `\n`); `chainHash(prevHash: string|null, rec): Promise<string>`; `validateSigner({nombre, cargo, declaracion, leidoCompleto}): {ok: boolean, errors: string[]}`; `pendingDocuments({manifest, accepted, required}): string[]` (ids que faltan o cuya huella/versión aceptada ya no es la vigente); `DECLARACION: string`; `REQUIRED_DOCUMENTS: ['acuerdo-tratamiento-datos','terminos-uso']`.

- [ ] **Step 1: Write the failing test** — `sha256Hex('abc')` igual al vector conocido `ba7816bf…15ad`; `chainHash(null, rec)` distinto de `chainHash('x', rec)`; cambiar un solo campo cambia la huella; `validateSigner` rechaza nombre de 1 palabra, cargo vacío, declaración distinta de `DECLARACION`, `leidoCompleto=false`; `pendingDocuments` devuelve el id cuando la versión aceptada tiene otra huella y `[]` cuando coincide.
- [ ] **Step 2: Run** `node tests/legal-acceptance.test.mjs` — Expected: FAIL (módulo no existe).
- [ ] **Step 3: Implement** con `crypto.subtle` (disponible en Node 22 y Deno); sin dependencias.
- [ ] **Step 4: Run** — Expected: `legal-acceptance ok`.

### Task 2: Migración de tablas, solo-inserción y RLS

**Files:**
- Create: `supabase/migrations/202612160001_sw150_legal_acceptances.sql`
- Test: `tests/legal-acceptances-migration.test.mjs` (estático: lee el SQL)

**Interfaces:**
- Produces: tabla `public.legal_acceptances(id uuid pk, municipality_id, user_id, email, signer_name, signer_role, document_id, document_version, document_sha256, template_sha256, rendered_data jsonb, accepted_at timestamptz default now(), ip, user_agent, auth_method, read_to_end boolean, prev_hash, record_hash)`; `REVOKE UPDATE, DELETE` para `anon`/`authenticated`; trigger que rechaza UPDATE/DELETE incluso con `service_role`; política SELECT solo del propio municipio para `municipal_admin`; sin política INSERT para la app (solo la función).

- [ ] **Step 1: Write the failing test** que afirma en el texto del SQL: la tabla existe, `ENABLE ROW LEVEL SECURITY`, el trigger de solo-inserción, ningún `GRANT UPDATE|DELETE`, y la política SELECT filtra por municipio como las demás migraciones.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Write the migration** siguiendo el patrón de `202610120001_sw081_fleet_live_state.sql` y la migración de auditoría append-only SW-142.
- [ ] **Step 4: Run** — Expected: pass. Las pruebas contra Postgres real quedan en `tests/integration/` y requieren Supabase local en Windows (se anota como no corrido en la VM).

### Task 3: Edge Function `accept-legal-documents`

**Files:**
- Create: `supabase/functions/accept-legal-documents/handler.js`, `supabase/functions/accept-legal-documents/index.ts`
- Test: `tests/accept-legal-documents.test.mjs`

**Interfaces:**
- Consumes: Task 1.
- Produces: `createAcceptLegalHandler({ createClient, env, manifest, now })` → `(req) => Response`; POST `{nombre, cargo, declaracion, leido_completo, documentos:[{id, sha256}], reauth_token}` → `201 {constancia_id}`; errores: 400 validación, 401 sin sesión o reautenticación inválida, 403 rol no administrador, 409 huella ya no vigente.

- [ ] **Step 1: Write the failing tests** con clientes falsos: 401 sin `Authorization`; 403 para `driver`; 409 si `sha256` no es el del manifiesto; 400 si `validateSigner` falla; éxito inserta un eslabón por documento con `accepted_at` del reloj inyectado (ignora cualquier fecha del cuerpo) y `prev_hash` igual al último `record_hash` del municipio; dos llamadas concurrentes simuladas no repiten `prev_hash` (se usa el bloqueo de la RPC de Task 2 o reintento).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** el handler (patrón de `create-municipality-account/handler.js`: CORS, JWT del llamante, `service_role` solo aquí); IP y agente del encabezado; el método de autenticación sale del `reauth_token` validado contra Supabase Auth.
- [ ] **Step 4: Run** — Expected: `accept-legal-documents ok`.

### Task 4: Pantalla bloqueante y compuerta en el frontend

**Files:**
- Create: `frontend/components/legal-acceptance-screen.js`
- Modify: `frontend/auth-gate.js`
- Test: `tests/legal-acceptance-screen.test.mjs`, `tests/legal-acceptance-gate.test.mjs`

**Interfaces:**
- Consumes: Tasks 1 y 3.
- Produces: `renderLegalAcceptance({ documents, errorMessage, canSubmit, busy }): string` (texto escapado, botón **Aceptar y continuar** deshabilitado hasta `canSubmit`); la compuerta usa `pendingDocuments` y solo actúa con `window.SMARTWASTE_LEGAL_ACCEPTANCE === true` y rol `municipal_admin`.

- [ ] **Step 1: Write the failing tests**: el HTML escapa nombre/cargo con `<script>`; el botón está deshabilitado sin lectura completa; con la bandera apagada `initAuthGate` no cambia su salida actual (pruebas existentes `auth-gate*.test.mjs` siguen verdes); supervisor, despachador y conductor nunca ven la pantalla.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** pantalla y compuerta; el texto de cada documento se carga desde `docs/legal/` copiado al build (mismo origen que las páginas públicas).
- [ ] **Step 4: Run** los dos tests nuevos y `node tests/auth-gate*.test.mjs` uno por uno — Expected: ok.

### Task 5: Constancia descargable y artículo de ayuda

**Files:**
- Create: `shared/legal-receipt.js`, `docs/ayuda/aceptar-documentos-legales.md`
- Test: `tests/legal-receipt.test.mjs`

**Interfaces:**
- Produces: `buildReceiptHtml({ record, documents }): string` (HTML imprimible y escapado con firmante, versión, huellas y fecha del servidor; el usuario lo guarda como PDF desde el navegador); artículo de ayuda para administradores (regla de mantenimiento de H4).

- [ ] **Step 1: Write the failing test**: la constancia incluye las huellas, escapa HTML del nombre, y el artículo de ayuda pasa `tests/ayuda-contenido.test.mjs` (agregar su id a `REQUIRED`).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** constancia HTML y artículo (80–450 palabras, sin "demo").
- [ ] **Step 4: Run** — Expected: ok. Cierre: pruebas de la rama una por una, revisión independiente de toda la rama con el Review Focus, y lista de fallos frente a `main`.

### Task 6: Envío de la constancia por correo con Resend

**Files:**
- Create: `shared/legal-email.js`
- Modify: `supabase/functions/accept-legal-documents/handler.js`
- Test: `tests/legal-email.test.mjs`

**Interfaces:**
- Consumes: Tasks 3 y 5. Produces: `buildReceiptEmail({ record, documents, from, to }): { from: string, to: string[], subject: string, html: string }`; `sendViaResend({ fetchImpl, apiKey, message }): Promise<{ ok: boolean, status: number }>` que hace `POST https://api.resend.com/emails` con `Authorization: Bearer <apiKey>` (mismo patrón que `request-municipality-signup`).

- [ ] **Step 1: Write the failing test**: con `fetchImpl` falso, el cuerpo lleva `from`, `to`, `subject` y `html` con huellas y nombre escapado; la clave solo viaja en el encabezado y nunca en el cuerpo, el HTML ni los registros; se envían dos mensajes (firmante y MT IT Services, este a `LEGAL_NOTIFY_EMAIL`); si Resend responde 4xx/5xx o `fetchImpl` lanza, la aceptación ya guardada NO se revierte y la respuesta trae `correo_enviado: false`; sin `RESEND_API_KEY` no se intenta enviar y se informa.
- [ ] **Step 2: Run** `node tests/legal-email.test.mjs` — Expected: FAIL.
- [ ] **Step 3: Implement** ambos módulos; secretos `RESEND_API_KEY`, `LEGAL_FROM_EMAIL`, `LEGAL_NOTIFY_EMAIL` solo en el entorno de la función, nunca en el repo. La constancia va como HTML en el cuerpo; el adjunto queda a decidir si la constancia existe como archivo.
- [ ] **Step 4: Run** — Expected: `legal-email ok`.
- [ ] **Step 5: Documentar en `docs/legal/README.md` los pasos manuales:** guardar los tres secretos con `supabase secrets set`, y verificar el dominio de envío en Resend (SPF y DKIM) antes de usar un remitente propio; `onboarding@resend.dev` es solo de pruebas.

## Fuera de alcance (decisiones tomadas)

- **PDF nativo:** se difiere; la constancia HTML se imprime como PDF desde el navegador.
- **Exportación mensual y sellado de tiempo de tercero:** mejoras posteriores.
- **Activar en producción:** requiere H2 cerrado y copias de seguridad reales.
