// GENERADO por scripts/build-legal-bundle.mjs: no editar a mano.
export const manifest = {
  "documents": [
    {
      "id": "acuerdo-tratamiento-datos",
      "titulo": "Acuerdo de tratamiento de datos personales",
      "version": "0.1",
      "vigencia": "2026-12-10",
      "estado": "borrador",
      "archivo": "acuerdo-tratamiento-datos.md",
      "sha256": "a917e8dbfc8e16ab01687c289ba569eb4c15b39accc5f0cb59364100dca30371",
      "pendientes": 13
    },
    {
      "id": "aviso-conductor",
      "titulo": "Aviso al conductor sobre el registro de ubicación",
      "version": "0.1",
      "vigencia": "2026-12-10",
      "estado": "borrador",
      "archivo": "aviso-conductor.md",
      "sha256": "49722889d47f953ccd7c57dc451399127e8bc36fab176889dbf49367a6160f60",
      "pendientes": 2
    },
    {
      "id": "aviso-mapa-publico",
      "titulo": "Aviso del mapa público en vivo",
      "version": "0.1",
      "vigencia": "2026-12-10",
      "estado": "borrador",
      "archivo": "aviso-mapa-publico.md",
      "sha256": "c84587087ba2e7d01dc2e50aadd0c191f2155737f353c670c63368e5ef2962c8",
      "pendientes": 1
    },
    {
      "id": "contrato-servicio",
      "titulo": "Contrato de servicio y licencia de SmartWaste IA",
      "version": "0.1",
      "vigencia": "2026-12-10",
      "estado": "borrador",
      "archivo": "contrato-servicio.md",
      "sha256": "9b6a13a5e6fabd77692ec1b05de62d87d10059610ea52d4383f0aa09bfc779cb",
      "pendientes": 9
    },
    {
      "id": "politica-privacidad",
      "titulo": "Política de privacidad de SmartWaste IA",
      "version": "0.1",
      "vigencia": "2026-12-10",
      "estado": "borrador",
      "archivo": "politica-privacidad.md",
      "sha256": "7321ce7560c377ed83cec3218641c52f628b0ef065f1c3a8624deade18c9c6f9",
      "pendientes": 5
    },
    {
      "id": "procedimientos-internos",
      "titulo": "Procedimientos internos de privacidad y seguridad de MT IT Services",
      "version": "0.1",
      "vigencia": "2026-12-10",
      "estado": "borrador",
      "archivo": "procedimientos-internos.md",
      "sha256": "0a4493585f3ca81f06e94f27b89fc13de36d3a7779af310ad8b85f75b5381668",
      "pendientes": 9
    },
    {
      "id": "terminos-uso",
      "titulo": "Términos de uso de SmartWaste IA",
      "version": "0.1",
      "vigencia": "2026-12-10",
      "estado": "borrador",
      "archivo": "terminos-uso.md",
      "sha256": "d52a4fd0ff7ceffd938596cd875b98ee5fad901a9e52c4ecca2c58219b37665f",
      "pendientes": 1
    }
  ]
};
export const templates = {
  "acuerdo-tratamiento-datos": "---\nid: acuerdo-tratamiento-datos\ntitulo: Acuerdo de tratamiento de datos personales\nversion: 0.1\nvigencia: 2026-12-10\nestado: borrador\naudiencia: representante legal del ayuntamiento\n---\n\n# Acuerdo de tratamiento de datos personales\n\nBorrador para revisión del abogado. No es un texto vigente.\n\n## Partes y roles\n\nEl Ayuntamiento de {{ayuntamiento.nombre_oficial}} es el responsable de los datos personales que se tratan en SmartWaste IA. Decide para qué se usan y quién tiene cuenta.\n\nMT IT Services, [[POR DEFINIR: razón social, RNC y domicilio de MT IT Services]], es el encargado. Trata los datos únicamente por cuenta del Ayuntamiento y siguiendo sus instrucciones, tal como lo establece la Ley 172-13 de protección de datos personales.\n\nCompromiso principal: MT IT Services trata los datos personales del Ayuntamiento únicamente para prestar el servicio contratado y según las instrucciones del Ayuntamiento. No los vende, no los usa para publicidad ni para entrenar sistemas propios, y no los comparte con terceros salvo los subencargados listados en este acuerdo o por orden de autoridad competente. Usar datos del Ayuntamiento para mejorar un modelo requiere un permiso aparte y por escrito.\n\n## Finalidades\n\nLos datos se tratan solo para: mostrar en el mapa del Ayuntamiento dónde va cada camión, medir kilómetros y tiempo de cada corrida, comprobar el avance de las rutas, calcular indicadores de consumo, costo y huella de carbono, generar reportes, dar acceso a las personas autorizadas y enviar los correos del servicio (invitaciones y constancias).\n\n## Datos tratados\n\n- Ubicación precisa del teléfono del conductor durante una ruta iniciada (latitud, longitud, precisión, velocidad, rumbo, fecha y hora).\n- Nombre, correo electrónico y teléfono de las cuentas del Ayuntamiento.\n- Identificador del dispositivo generado por la app (no es el número de teléfono ni el IMEI) y nivel de batería.\n- Datos de la operación: rutas, corridas, galones de combustible registrados, chequeos del camión.\n- Registros de seguridad: fecha, hora y dirección IP de los accesos y de las aceptaciones de este acuerdo.\n\nNo se tratan datos sensibles ni datos de menores de edad.\n\n## Personas afectadas\n\nConductores, despachadores, supervisores y administradores del Ayuntamiento. Los ciudadanos que usan el mapa público no se identifican y no se recogen datos personales de ellos.\n\n## Medidas de seguridad\n\n- Cada ayuntamiento accede solo a sus propios datos, mediante reglas de acceso por municipio en la base de datos.\n- Las comunicaciones viajan cifradas (HTTPS).\n- Las apps no contienen claves de administración.\n- Acceso del personal de MT IT Services limitado a lo necesario y con deber de confidencialidad que continúa después de terminada la relación.\n- Los registros de aceptación solo se pueden ampliar, no editar ni borrar. [[POR DEFINIR: confirmar que el registro de aceptación (hito H3) está activo antes de volver vigente este acuerdo]]\n- [[POR DEFINIR: copias de seguridad y frecuencia en el proyecto de producción]]\n\n## Subencargados\n\nEl Ayuntamiento autoriza a MT IT Services a usar estos proveedores, que tratan datos por cuenta de MT IT Services:\n\n| Proveedor | Para qué | Ubicación |\n| --- | --- | --- |\n| Supabase | Base de datos y autenticación | [[POR DEFINIR: región del proyecto de producción]] |\n| Vercel | Alojamiento de la web | [[POR DEFINIR: región]] |\n| Google | Inicio de sesión opcional con cuenta de Google | [[POR DEFINIR: confirmar]] |\n| Resend | Correo del servicio (invitaciones y constancias) | [[POR DEFINIR: región]] |\n\nMT IT Services avisará al Ayuntamiento antes de agregar o cambiar un subencargado.\n\n## Retención y borrado\n\nEl historial crudo de posiciones GPS se conserva 180 días, y ese plazo es configurable. Los resúmenes de corridas y los reportes se conservan mientras dure el contrato.\n\nAl terminar el contrato, MT IT Services devuelve los datos al Ayuntamiento y los borra en [[POR DEFINIR: plazo; punto de partida propuesto: 90 días, a validar con el abogado]]. No se borra lo que una ley obligue a conservar. [[POR DEFINIR: programar la purga automática de posiciones (pg_cron) antes de declarar el plazo de 180 días como vigente]]\n\n## Derechos de los titulares\n\nLas personas pueden pedir acceso a sus datos, su corrección, actualización o cancelación. El Ayuntamiento, como responsable, responde dentro de estos plazos: acceso en 5 días hábiles; rectificación, actualización y cancelación en 10 días hábiles, sin costo para la persona.\n\nSi MT IT Services recibe una solicitud, la reenvía al Ayuntamiento en [[POR DEFINIR: plazo de reenvío]] y colabora para entregar la información o ejecutar el cambio.\n\n## Incidentes\n\nSi MT IT Services detecta un acceso no autorizado, pérdida o alteración de datos del Ayuntamiento, se lo comunica en [[POR DEFINIR: plazo de aviso, que será un compromiso contractual]], con lo que sepa del alcance y las medidas tomadas.\n\n## Auditoría\n\nEl Ayuntamiento puede pedir por escrito información sobre las medidas de seguridad y el uso de subencargados. [[POR DEFINIR: frecuencia y condiciones de una auditoría]]\n\n## Transferencias internacionales\n\nAlgunos subencargados pueden almacenar datos fuera de la República Dominicana. Con este acuerdo, el Ayuntamiento autoriza expresamente esas transferencias a los subencargados listados. [[POR DEFINIR: validar con el abogado el fundamento legal de la transferencia internacional]]\n",
  "terminos-uso": "---\nid: terminos-uso\ntitulo: Términos de uso de SmartWaste IA\nversion: 0.1\nvigencia: 2026-12-10\nestado: borrador\naudiencia: administrador del ayuntamiento\n---\n\n# Términos de uso de SmartWaste IA\n\nBorrador para revisión del abogado. No es un texto vigente.\n\n## Cuentas y roles\n\nCada cuenta pertenece a una sola persona y a un solo ayuntamiento. No se comparten usuarios ni contraseñas.\n\nEl administrador del Ayuntamiento crea las cuentas de supervisores, despachadores y conductores, y decide qué rol tiene cada quien. Nadie crea una cuenta de administrador por su cuenta: MT IT Services la registra o aprueba la solicitud.\n\n## Uso aceptable\n\nSmartWaste IA se usa para la gestión de la recolección de residuos del Ayuntamiento. No se usa para vigilar a personas fuera del trabajo, para fines ajenos al servicio, ni para intentar acceder a datos de otro ayuntamiento o a partes de la plataforma que no corresponden al rol.\n\n## Responsabilidad del ayuntamiento\n\nEl Ayuntamiento es responsable de las cuentas que crea y de lo que se hace con ellas. Debe informar a su personal, antes de usar la app, qué datos se registran, usando el Aviso al conductor, y mantener actualizados los datos de camiones y costos que configura.\n\n## Datos demo y de prueba\n\nLos datos de demostración se identifican con la etiqueta \"Datos demo · no producción\" y no son reales. Las corridas marcadas como prueba no se publican en el mapa público y pueden ser borradas.\n\n## Disponibilidad\n\nMT IT Services procura que el servicio esté disponible de forma continua. [[POR DEFINIR: nivel de disponibilidad, ventanas de mantenimiento y avisos]]. La app del conductor puede seguir registrando la ruta sin internet y sincroniza cuando vuelve la conexión.\n"
};
