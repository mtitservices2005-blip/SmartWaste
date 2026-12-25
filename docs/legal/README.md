# Textos legales de SmartWaste IA

Esta carpeta guarda los textos que el ayuntamiento acepta y los avisos al personal y al público. Todos son borradores hasta que un abogado dominicano los revise.

Tres reglas:

1. **Un texto por archivo.** Cada archivo empieza con un bloque de datos (`id`, `titulo`, `version`, `vigencia`, `estado`, `audiencia`). La plantilla está en `_PLANTILLA.md`.
2. **La huella sale del manifiesto.** `manifest.json` guarda el SHA-256 de cada texto, calculado con saltos de línea y espacios normalizados. Después de editar un texto, ejecuta `node scripts/legal-docs.mjs --write` y verifica con `--check`.
3. **Un documento no pasa de `borrador` mientras tenga `[[POR DEFINIR: ...]]`.** `node scripts/legal-docs.mjs --pendientes` lista lo que falta.

Pruebas: `node tests/legal-docs.test.mjs`, `node tests/legal-manifest.test.mjs` y `node tests/legal-docs-content.test.mjs`.

## Aceptación en pantalla (SW-150, H3) — apagada hasta cerrar H2

El administrador del ayuntamiento no ve nada hasta aceptar `acuerdo-tratamiento-datos` y `terminos-uso`. Queda un registro de solo inserción (`legal_acceptances`) con nombre, cargo, fecha del servidor, versión, huella de la plantilla, huella del texto que leyó y una cadena de huellas entre registros. El correo de constancia sale por Resend.

Para activarla, **en este orden**:

1. Cerrar H2 (revisión del abogado y los 43 `[[POR DEFINIR]]`; los documentos dejan de ser `borrador`).
2. Tener copias de seguridad reales de la base (los registros son prueba legal y no se pueden recuperar).
3. Aplicar la migración `202612160001_sw150_legal_acceptances.sql`.
4. Regenerar el paquete de textos (`node scripts/legal-docs.mjs --write` y luego `node scripts/build-legal-bundle.mjs --write`; hay una prueba que falla si quedó desactualizado) y desplegar: `supabase functions deploy accept-legal-documents`. Verificar en el primer despliegue que el empaquetado incluye `shared/`; si no, mover ese código a `supabase/functions/_shared`. Los textos ya viajan dentro de `legal-bundle.js`.
5. Poner los secretos solo en la función (nunca en el frontend):
   `supabase secrets set RESEND_API_KEY=... LEGAL_FROM_EMAIL="SmartWaste <legal@tu-dominio>" LEGAL_NOTIFY_EMAIL=correo-de-MT-IT`
6. En Resend, verificar el dominio emisor (registros SPF y DKIM). `onboarding@resend.dev` solo sirve para pruebas y solo entrega al dueño de la cuenta.
7. Publicar el frontend con la variable de entorno `SMARTWASTE_LEGAL_ACCEPTANCE=true` en el hosting (el build copia `/legal/` e inyecta `window.SMARTWASTE_LEGAL_ACCEPTANCE = true`; sin ella no se publica nada) y probar en navegador con una cuenta de prueba (leer hasta el final, contraseña equivocada, contraseña correcta, correo recibido).
8. Actualizar el artículo `docs/ayuda/aceptar-terminos.md` (hoy dice que la app aún no pide aceptar en pantalla) y agregar el paso a paso.

Si el correo falla, la aceptación se conserva y la respuesta trae `correo_enviado: false`.

Límites conocidos: el bloqueo de pantalla es un aviso de interfaz (el valor legal está en el registro); el dueño de la base puede desactivar triggers, por eso existe `verifyChain()` (shared/legal-acceptance.js) para recalcular la cadena y la copia por correo. Antes de activar, revisar `secure_password_change` en Auth (supabase/config.toml).
