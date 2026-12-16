---
id: politica-privacidad
titulo: Política de privacidad de SmartWaste IA
version: 0.1
vigencia: 2026-12-10
estado: borrador
audiencia: público
---

# Política de privacidad de SmartWaste IA

Aplica a la plataforma web SmartWaste IA y a la app SmartWaste Conductor (Android). Borrador para revisión del abogado.

## Quién es responsable y quién encargado

SmartWaste IA es una plataforma de gestión de recolección de residuos desarrollada y operada por MT IT Services, [[POR DEFINIR: razón social y domicilio de MT IT Services]], y usada por ayuntamientos y operadores de recolección.

El ayuntamiento que contrata el servicio es el responsable de los datos: decide para qué se usan y quién tiene cuenta. MT IT Services es el encargado: los trata por cuenta del ayuntamiento y siguiendo sus instrucciones. Cada ayuntamiento ve únicamente sus propios datos.

## Datos que se tratan

- **Ubicación precisa del teléfono** (latitud, longitud, precisión, velocidad y rumbo, con fecha y hora), solo durante una ruta iniciada por el conductor.
- **Correo electrónico y nombre de la cuenta**, con inicio de sesión por correo y contraseña o con Google.
- **Identificador del dispositivo**, generado por la app. No es tu número de teléfono ni el IMEI.
- **Nivel de batería** del teléfono.
- **Teléfono de contacto** del conductor, que registra el ayuntamiento.
- **Registros de seguridad**: fecha, hora y dirección IP de los accesos a la plataforma.
- **Datos del recorrido** que registra el conductor: inicio y fin de ruta y galones de combustible.

## Para qué se usan

Para mostrar en el mapa del ayuntamiento dónde va el camión, medir kilómetros recorridos, comprobar el avance de la ruta, calcular indicadores de consumo, vincular el teléfono con el vehículo, avisar si un teléfono se apagará durante el recorrido y generar reportes de operación. No se usan para publicidad ni para entrenar sistemas propios.

## Con quién se comparten

No vendemos datos personales. Los datos se almacenan y procesan con proveedores que actúan por cuenta de MT IT Services:

- Supabase: base de datos y autenticación.
- Vercel: alojamiento de la web.
- Resend: envío de correos del servicio, como invitaciones y constancias.
- Google: inicio de sesión, solo si el conductor lo elige.

Los datos de un ayuntamiento solo los ve el personal autorizado de ese ayuntamiento. Podemos divulgar datos si una ley o una autoridad competente lo exige.

## Ubicación en segundo plano

Para que el ayuntamiento vea el camión mientras la ruta está en curso, la app sigue enviando la ubicación aunque la pantalla esté apagada o la app esté en segundo plano. Esto ocurre solo durante una ruta iniciada por el conductor, y Android muestra una notificación permanente: "SmartWaste está registrando tu recorrido". Al terminar la ruta, el registro se detiene. El conductor puede retirar el permiso desde los ajustes de Android, pero sin él la app no puede registrar el recorrido.

## Qué ve el público

El mapa público "En vivo" muestra únicamente la posición del camión, el nombre de la ruta y su estado, y solo mientras hay una corrida activa. No muestra nombres, correos, teléfonos, placas ni consumo. Las corridas marcadas como prueba no se publican.

## Conservación

El historial crudo de posiciones GPS se conserva 180 días. Los resúmenes y reportes se conservan mientras dure el contrato del ayuntamiento. Al terminar el contrato, los datos se devuelven o se borran en [[POR DEFINIR: plazo de devolución o borrado]]. Al desinstalar la app se borran los datos locales del teléfono. [[POR DEFINIR: programar la purga automática de posiciones (pg_cron) antes de declarar este plazo como vigente]]

## Derechos y plazos

Puedes pedir acceso a tus datos, su corrección, actualización o cancelación. El ayuntamiento, como responsable, responde en 5 días hábiles para el acceso y en 10 días hábiles para la rectificación, actualización o cancelación, sin costo para ti. Escribe desde el correo de tu cuenta a la dirección de contacto y trasladaremos tu solicitud al ayuntamiento.

## Seguridad

Las comunicaciones viajan cifradas (HTTPS). Cada ayuntamiento accede solo a sus propios datos mediante reglas de acceso por municipio, y las apps no contienen claves de administración. El proveedor de alojamiento puede mantener registros técnicos de acceso, como la dirección IP, por razones de seguridad y funcionamiento. La plataforma no usa cookies de seguimiento ni publicidad. Solo guarda preferencias locales del navegador, como el tema claro u oscuro y el estilo del mapa.

## Menores

La plataforma está dirigida a personal adulto de operaciones municipales y no está pensada para menores de edad.

## Cambios

Cada versión de esta política lleva un número y una fecha de vigencia. Si cambiamos el texto de forma importante, lo avisaremos en la plataforma o por correo, y los administradores de los ayuntamientos deberán aceptar la nueva versión. [[POR DEFINIR: confirmar que el registro de aceptación (hito H3) está activo antes de volver vigente este texto]]

## Contacto

MT IT Services · [[POR DEFINIR: correo de soporte y privacidad]] · mtitservices.net
