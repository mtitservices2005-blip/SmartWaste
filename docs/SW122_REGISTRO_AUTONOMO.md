# SW-122 · Registro autónomo de ayuntamientos

Estado: implementado en la rama `feature/sw122-registro-autonomo`, **sin commit, push, PR ni despliegue** (CLAUDE.md regla 10). Nada de esto está aplicado en staging ni en producción: todo lo de abajo es `CODE_ONLY` hasta que se despliegue y se pruebe contra el sistema real (regla 6).

## Flujo

1. **Solicitud pública** (`/solicitar-acceso`): el ayuntamiento llena nombre, contacto, correo, teléfono y cargo. No se crea ninguna cuenta. Se guarda una fila `pending` y se avisa por correo (Resend) a quien administra la plataforma.
2. **Revisión** (Master Admin → *Solicitudes de acceso*): aprobar genera un enlace personal de un solo uso que vence en 7 días; se muestra **una vez** para copiarlo y enviarlo. Volver a aprobar invalida el enlace anterior. Rechazar guarda una nota opcional y vence cualquier enlace sin usar.
3. **Canje** (`/registro?t=<token>`): quien recibe el enlace confirma el nombre oficial y elige su propia contraseña (mínimo 10 caracteres). Se crean ayuntamiento (`onboarding`), cuenta `municipal_admin` con correo confirmado, y licencia de prueba de **30 días y 3 camiones** (sin cobro). La solicitud pasa a `completed`.

El alta manual de Master Admin (SW-120, "Nuevo ayuntamiento") sigue igual: 5 camiones y 60 días por defecto.

## Piezas

| Pieza | Archivo |
|---|---|
| Tablas + RLS | `supabase/migrations/202612030001_sw122_registro_autonomo.sql` |
| Función pública de solicitud | `supabase/functions/request-municipality-signup/` |
| Función de revisión (solo `mt_superadmin`) | `supabase/functions/review-municipality-signup/` |
| Función pública de canje | `supabase/functions/redeem-municipality-invite/` |
| Lógica compartida del navegador | `shared/municipality-signup.js` |
| Pantallas | `frontend/components/signup-screens.js`, `frontend/solicitar-acceso.{html,js}`, `frontend/registro.{html,js}`, `frontend/styles/signup.css` |
| Master Admin | `frontend/app.js` (sección *Solicitudes de acceso*) |
| Rutas y config | `vercel.json` (`/solicitar-acceso`, `/registro`), `scripts/build-frontend-config.mjs` |

## Seguridad y antispam

- Las tablas no dan permisos de escritura a `anon` ni `authenticated`; solo `mt_superadmin` lee. Toda escritura pasa por funciones con `service_role`, que nunca llega al navegador.
- El token es `swi_` + 32 bytes aleatorios; en la base solo se guarda su SHA-256. Un solo uso (se reclama de forma atómica), vence a los 7 días y solo vale si la solicitud sigue `approved`.
- Antispam en la solicitud: campo trampa `website`, 5 solicitudes por IP por hora, 3 por correo por día, tope global de 100 por día, cuerpo máximo ~5000 caracteres, solicitud pendiente del mismo correo no se duplica. De la IP solo se guarda un hash (sal opcional `SIGNUP_IP_SALT`).
- Si falla un paso del canje, se deshace todo en orden inverso y el enlace queda libre para reintentar.

## Para desplegar (requiere autorización de Miguel)

1. Aplicar la migración a staging. **No usar `supabase db push`** (el historial de `schema_migrations` de staging está incompleto); aplicar el SQL del archivo de forma controlada.
2. Desplegar las tres funciones. `request-municipality-signup` y `redeem-municipality-invite` **sin** verificación de JWT; `review-municipality-signup` **con** verificación de JWT.
3. Secretos en Supabase (los configura Miguel, nunca por chat): `RESEND_API_KEY`, `SIGNUP_NOTIFY_EMAIL`, `SIGNUP_FROM_EMAIL`; opcional `SIGNUP_IP_SALT`. Sin ellos la solicitud se guarda igual, pero no llega el aviso.
4. Redesplegar el frontend en Vercel (las páginas nuevas se publican con el build).
5. Prueba real de punta a punta con un correo de prueba, y registrar la evidencia antes de clasificarlo `VERIFIED_REAL`.

## Pruebas

`node tests/sw122-migracion.test.mjs`, `sw122-request-signup`, `sw122-review-signup`, `sw122-redeem-invite`, `sw122-registro-front`. Usan un Supabase simulado (`tests/helpers/fake-supabase.mjs`): prueban la lógica, no el sistema real.
