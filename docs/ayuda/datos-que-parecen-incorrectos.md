---
id: datos-que-parecen-incorrectos
titulo: Datos que parecen incorrectos
seccion: 9
audiencia: todos
lectura: 3
version_app: 1.0.4
actualizado: 2026-12-13
---
Antes de pensar que hay un error, revisa estas causas frecuentes. La mayoría tiene arreglo en la configuración.

## El combustible o el CO₂ salen en cero o faltan camiones

SmartWaste calcula los galones con los kilómetros medidos entre el rendimiento del camión. Si un camión no tiene **Rendimiento (km por galón)**, su combustible y su CO₂ no se calculan, y los reportes lo avisan. Agrega el rendimiento en **Flotilla**. Mira [Registrar camiones, rendimiento por galón y conductores](./registrar-camiones-y-conductores).

## Una corrida no aparece en los totales

- Solo suman las corridas reales **completadas**. Una corrida que sigue en curso todavía no cuenta.
- Las corridas marcadas como prueba se guardan, pero no suman. Mira [Marcar una corrida como prueba](./marcar-corrida-de-prueba).
- Marca **Incluir corridas de prueba** en los filtros de Métricas para verlas.

## Aparece "Aún no hay datos suficientes para proyectar"

La proyección se activa cuando hay corridas completadas en al menos 3 días del periodo.

## Las cifras de combustible no coinciden con lo que cargó el conductor

El combustible que ves es una estimación: kilómetros medidos entre el rendimiento configurado. Lo que el conductor anota al cargar sirve de control, pero no reemplaza la estimación. Si la diferencia es grande, revisa el rendimiento del camión.

## Los costos o el ahorro parecen fuera de lugar

Revisa en **Configuración** el precio del combustible, los días de operación por mes y el costo por hora. Los ahorros se calculan con esos valores.

## Si ya revisaste todo

Escríbenos con el enlace de abajo. Dinos qué reporte miras, el periodo, y qué número esperabas.
