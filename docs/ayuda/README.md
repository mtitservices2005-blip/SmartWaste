# Centro de ayuda de SmartWaste (`/ayuda`)

Cada archivo `docs/ayuda/<id>.md` es un artículo. El generador (`scripts/build-ayuda.mjs`) los convierte en páginas estáticas durante el build; nada generado se guarda en git.

## Formato de un artículo

```
---
id: elegir-contrasena        # igual al nombre del archivo, sin .md
titulo: Elegir contraseña o entrar con Google
seccion: 1                   # 1 a 10, ver SECCIONES en scripts/build-ayuda.mjs
audiencia: todos             # todos | administrador | despachador | conductor
lectura: 2                   # minutos, número entero
version_app: 1.0.4
actualizado: 2026-12-13
---
## Primer apartado

1. Pasos numerados y cortos.
```

- Markdown permitido: títulos `##` y `###`, párrafos, listas con `-` y `1.`, tablas con `|`, `**negrita**`, `` `código` ``, enlaces `https://`, `mailto:`, `#ancla` y `./otro-articulo`. Todo lo demás (HTML, `javascript:`) se rechaza.
- El bloque "¿Sigues con el problema?" lo agrega el generador; el correo sale de `_config.json`.
- Los textos siguen `docs/UX_COPY_GUIDE.md`: español claro, frases cortas, textos exactos de los botones.
- Solo se describe lo que la app hace hoy.

## Cómo probar

```
node tests/ayuda-lib.test.mjs
node tests/ayuda-build.test.mjs
node tests/ayuda-contenido.test.mjs
node scripts/build-frontend-config.mjs   # genera dist/ayuda/
```

## Paquete sin internet del APK

`mobile/scripts/build-web.mjs` genera `mobile/www/ayuda/` solo con los artículos de la sección 6 (audiencia `conductor` o `todos`), con enlaces relativos y el índice del buscador incrustado.

## Regla de mantenimiento (propuesta)

Ningún hito SW-XXX que cambie lo que ve el usuario se cierra sin su artículo de ayuda nuevo o actualizado (campo `actualizado` y `version_app` al día). Esta regla es una propuesta del hito H4: queda por decidir si el Project Owner la incorpora a `CLAUDE.md`.

## Ayuda contextual (H5)

El icono "?" del riel abre, en otra pestaña, el artículo de la pantalla en la que está la persona. Qué artículo corresponde a cada pantalla lo dice `ayuda-map.json` (pantalla → `id` del artículo):

- Pantallas válidas: `resumen`, `supervisor`, `ciudadania`, `impacto`, `configuracion`, `master` y `operaciones/<vista>` (`mapa`, `rutas`, `flota`, `incidencias`, `basura`, `descargas`, `estadisticas`).
- Una pantalla que no aparece en el mapa simplemente no muestra el icono. Al compilar, un `id` que no existe se descarta, y `tests/ayuda-contextual.test.mjs` falla si el mapa apunta a una pantalla desconocida o a un artículo inexistente.
- Para dar ayuda a una pantalla nueva: escribir el artículo y añadir una línea al mapa. No hay que tocar código.
- El mapa no va en el paquete sin internet del APK (el conductor usa el enlace "Ayuda" de su propia app).
