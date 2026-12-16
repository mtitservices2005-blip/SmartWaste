# Textos legales de SmartWaste IA

Esta carpeta guarda los textos que el ayuntamiento acepta y los avisos al personal y al público. Todos son borradores hasta que un abogado dominicano los revise.

Tres reglas:

1. **Un texto por archivo.** Cada archivo empieza con un bloque de datos (`id`, `titulo`, `version`, `vigencia`, `estado`, `audiencia`). La plantilla está en `_PLANTILLA.md`.
2. **La huella sale del manifiesto.** `manifest.json` guarda el SHA-256 de cada texto, calculado con saltos de línea y espacios normalizados. Después de editar un texto, ejecuta `node scripts/legal-docs.mjs --write` y verifica con `--check`.
3. **Un documento no pasa de `borrador` mientras tenga `[[POR DEFINIR: ...]]`.** `node scripts/legal-docs.mjs --pendientes` lista lo que falta.

Pruebas: `node tests/legal-docs.test.mjs`, `node tests/legal-manifest.test.mjs` y `node tests/legal-docs-content.test.mjs`.
