---
id: camion-no-se-mueve-en-el-mapa
titulo: El camión no se mueve en el mapa
seccion: 9
audiencia: todos
lectura: 3
version_app: 1.0.4
actualizado: 2026-12-13
---
El mapa se mueve con las posiciones que envía el teléfono del conductor. Si un camión parece quieto, revisa estas causas en orden.

## 1. ¿El conductor inició el recorrido?

El teléfono solo envía posiciones durante una corrida. El conductor debe tocar **Iniciar ruta**. Sin corrida activa, el camión aparece como **Disponible**, aunque se esté moviendo.

## 2. ¿Qué estado muestra?

- **Sin señal:** hay una corrida activa, pero la última posición tiene más de 90 segundos. Casi siempre es un teléfono sin internet o con la app detenida.
- **Detenido:** el camión lleva más de 5 minutos casi sin moverse. Puede ser una pausa normal, una descarga o un problema.
- **En ruta:** está reportando con normalidad.

## 3. Pídele al conductor que revise el teléfono

1. La notificación **SmartWaste está registrando tu recorrido** debe estar visible. Si no está, el seguimiento no está activo.
2. El permiso de ubicación debe estar en **Permitir todo el tiempo**.
3. La batería de la app debe estar en **Sin restricciones**. Mira [La app se cierra](./la-app-se-cierra).
4. Debe haber señal o datos móviles. Si no los hay, las posiciones se envían cuando vuelva la conexión.

## 4. Espera unos segundos

Con buena señal llega una posición cada 15 segundos o menos. Si acaba de recuperar la conexión, el marcador puede tardar en ponerse al día.

## Si sigue sin moverse

Pídele al conductor que termine el recorrido con **Terminar ruta** y lo inicie otra vez. Si el problema se repite, escríbenos con el enlace de abajo: dinos qué camión, la hora y el estado que ves.
