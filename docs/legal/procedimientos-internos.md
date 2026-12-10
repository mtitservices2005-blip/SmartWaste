---
id: procedimientos-internos
titulo: Procedimientos internos de privacidad y seguridad de MT IT Services
version: 0.1
vigencia: 2026-12-10
estado: borrador
audiencia: interno
---

# Procedimientos internos de privacidad y seguridad

Documento interno de MT IT Services. Borrador para revisión del abogado.

## Inventario de datos

| Dato | Finalidad | Dónde se guarda | Retención |
| --- | --- | --- | --- |
| Ubicación precisa del conductor | Mapa en vivo, kilómetros y avance de ruta | Base de datos Supabase | Historial crudo 180 días, configurable, [[POR DEFINIR: programar la purga automática (pg_cron)]]; resúmenes mientras dure el contrato |
| Correo y nombre de la cuenta | Acceso y administración de cuentas | Autenticación Supabase | Mientras exista la cuenta |
| Teléfono del conductor | Contacto operativo del ayuntamiento | Base de datos Supabase | Mientras exista el conductor |
| Identificador del dispositivo | Vincular teléfono y camión, evitar envíos duplicados | Base de datos Supabase | [[POR DEFINIR: confirmar retención]] |
| Nivel de batería | Avisar si un teléfono se apagará | Base de datos Supabase | [[POR DEFINIR: confirmar si se guarda historial o solo el último valor]] |
| Datos de recorrido (inicio, fin, galones de combustible) | Métricas y reportes | Base de datos Supabase | Mientras dure el contrato |
| Registros de aceptación de documentos | Prueba de qué texto aceptó el ayuntamiento | Base de datos Supabase, con exportación mensual externa | [[POR DEFINIR: plazo mínimo de conservación, a validar con el abogado]] |
| Correos del servicio enviados | Invitaciones y constancias | Resend | [[POR DEFINIR: retención del proveedor]] |

## Subencargados

La lista vigente está en el Acuerdo de tratamiento de datos (Supabase, Vercel, Google y Resend). Para agregar o cambiar un proveedor: evaluar qué datos recibiría y dónde los guarda, actualizar el acuerdo con una versión nueva, avisar a cada ayuntamiento antes de usarlo y actualizar el inventario de este documento.

## Solicitud de derechos

1. Registrar la solicitud con la fecha de recibo y el correo desde el que llegó.
2. Reenviarla al ayuntamiento responsable en [[POR DEFINIR: plazo de reenvío]].
3. Colaborar con el ayuntamiento para reunir los datos o ejecutar el cambio.
4. Plazos que debe cumplir el ayuntamiento: acceso en 5 días hábiles; rectificación, actualización o cancelación en 10 días hábiles, sin costo para la persona.
5. Dejar constancia de la respuesta y de la fecha en que se dio.

## Incidentes de seguridad

1. Detectar y registrar el momento y la fuente.
2. Contener: revocar sesiones, rotar claves o cerrar el acceso afectado.
3. Evaluar qué datos y qué ayuntamientos se vieron afectados.
4. Avisar a cada ayuntamiento afectado en el plazo fijado en el acuerdo ([[POR DEFINIR: plazo de aviso]]).
5. Corregir la causa y escribir un informe corto de lo ocurrido.

## Manual de seguridad

- La clave de administración (`service_role`) de Supabase nunca se expone al frontend ni a dispositivos como las apps de los conductores.
- Cada ayuntamiento accede solo a sus datos mediante reglas de acceso por municipio, probadas con pruebas automáticas.
- Los secretos (por ejemplo, la clave de Resend) se guardan en Supabase y nunca en el repositorio ni en conversaciones.
- Los accesos del personal de MT IT Services se limitan a lo necesario y se revisan [[POR DEFINIR: frecuencia]].
- Antes de depender de los registros de aceptación como prueba, el proyecto de producción debe tener copias de seguridad reales. [[POR DEFINIR: confirmar que el registro de aceptación (hito H3) y su exportación mensual están activos antes de volver vigente este texto]]
- Las exportaciones mensuales de los registros de aceptación se guardan fuera de la base de datos.
