---
id: acuerdo-tratamiento-datos
titulo: Acuerdo de tratamiento de datos personales
version: 0.1
vigencia: 2026-12-10
estado: borrador
audiencia: representante legal del ayuntamiento
---

# Acuerdo de tratamiento de datos personales

Borrador para revisión del abogado. No es un texto vigente.

## Partes y roles

El Ayuntamiento de [[POR DEFINIR: nombre oficial del ayuntamiento]] es el responsable de los datos personales que se tratan en SmartWaste IA. Decide para qué se usan y quién tiene cuenta.

MT IT Services, [[POR DEFINIR: razón social, RNC y domicilio de MT IT Services]], es el encargado. Trata los datos únicamente por cuenta del Ayuntamiento y siguiendo sus instrucciones, tal como lo establece la Ley 172-13 de protección de datos personales.

Compromiso principal: MT IT Services trata los datos personales del Ayuntamiento únicamente para prestar el servicio contratado y según las instrucciones del Ayuntamiento. No los vende, no los usa para publicidad ni para entrenar sistemas propios, y no los comparte con terceros salvo los subencargados listados en este acuerdo o por orden de autoridad competente. Usar datos del Ayuntamiento para mejorar un modelo requiere un permiso aparte y por escrito.

## Finalidades

Los datos se tratan solo para: mostrar en el mapa del Ayuntamiento dónde va cada camión, medir kilómetros y tiempo de cada corrida, comprobar el avance de las rutas, calcular indicadores de consumo, costo y huella de carbono, generar reportes, dar acceso a las personas autorizadas y enviar los correos del servicio (invitaciones y constancias).

## Datos tratados

- Ubicación precisa del teléfono del conductor durante una ruta iniciada (latitud, longitud, precisión, velocidad, rumbo, fecha y hora).
- Nombre, correo electrónico y teléfono de las cuentas del Ayuntamiento.
- Identificador del dispositivo generado por la app (no es el número de teléfono ni el IMEI) y nivel de batería.
- Datos de la operación: rutas, corridas, galones de combustible registrados, chequeos del camión.
- Registros de seguridad: fecha, hora y dirección IP de los accesos y de las aceptaciones de este acuerdo.

No se tratan datos sensibles ni datos de menores de edad.

## Personas afectadas

Conductores, despachadores, supervisores y administradores del Ayuntamiento. Los ciudadanos que usan el mapa público no se identifican y no se recogen datos personales de ellos.

## Medidas de seguridad

- Cada ayuntamiento accede solo a sus propios datos, mediante reglas de acceso por municipio en la base de datos.
- Las comunicaciones viajan cifradas (HTTPS).
- Las apps no contienen claves de administración.
- Acceso del personal de MT IT Services limitado a lo necesario y con deber de confidencialidad que continúa después de terminada la relación.
- Los registros de aceptación solo se pueden ampliar, no editar ni borrar. [[POR DEFINIR: confirmar que el registro de aceptación (hito H3) está activo antes de volver vigente este acuerdo]]
- [[POR DEFINIR: copias de seguridad y frecuencia en el proyecto de producción]]

## Subencargados

El Ayuntamiento autoriza a MT IT Services a usar estos proveedores, que tratan datos por cuenta de MT IT Services:

| Proveedor | Para qué | Ubicación |
| --- | --- | --- |
| Supabase | Base de datos y autenticación | [[POR DEFINIR: región del proyecto de producción]] |
| Vercel | Alojamiento de la web | [[POR DEFINIR: región]] |
| Google | Inicio de sesión opcional con cuenta de Google | [[POR DEFINIR: confirmar]] |
| Resend | Correo del servicio (invitaciones y constancias) | [[POR DEFINIR: región]] |

MT IT Services avisará al Ayuntamiento antes de agregar o cambiar un subencargado.

## Retención y borrado

El historial crudo de posiciones GPS se conserva 180 días, y ese plazo es configurable. Los resúmenes de corridas y los reportes se conservan mientras dure el contrato.

Al terminar el contrato, MT IT Services devuelve los datos al Ayuntamiento y los borra en [[POR DEFINIR: plazo; punto de partida propuesto: 90 días, a validar con el abogado]]. No se borra lo que una ley obligue a conservar. [[POR DEFINIR: programar la purga automática de posiciones (pg_cron) antes de declarar el plazo de 180 días como vigente]]

## Derechos de los titulares

Las personas pueden pedir acceso a sus datos, su corrección, actualización o cancelación. El Ayuntamiento, como responsable, responde dentro de estos plazos: acceso en 5 días hábiles; rectificación, actualización y cancelación en 10 días hábiles, sin costo para la persona.

Si MT IT Services recibe una solicitud, la reenvía al Ayuntamiento en [[POR DEFINIR: plazo de reenvío]] y colabora para entregar la información o ejecutar el cambio.

## Incidentes

Si MT IT Services detecta un acceso no autorizado, pérdida o alteración de datos del Ayuntamiento, se lo comunica en [[POR DEFINIR: plazo de aviso, que será un compromiso contractual]], con lo que sepa del alcance y las medidas tomadas.

## Auditoría

El Ayuntamiento puede pedir por escrito información sobre las medidas de seguridad y el uso de subencargados. [[POR DEFINIR: frecuencia y condiciones de una auditoría]]

## Transferencias internacionales

Algunos subencargados pueden almacenar datos fuera de la República Dominicana. Con este acuerdo, el Ayuntamiento autoriza expresamente esas transferencias a los subencargados listados. [[POR DEFINIR: validar con el abogado el fundamento legal de la transferencia internacional]]
