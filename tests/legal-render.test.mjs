// H3 / Tarea 0: los textos legales son plantillas; solo 5 datos propios del ayuntamiento se insertan, con una lista cerrada.
import assert from 'node:assert/strict';
import { LEGAL_FIELDS, renderLegalDocument } from '../shared/legal-render.js';

assert.deepEqual(LEGAL_FIELDS, ['nombre_oficial', 'domicilio', 'representante_nombre', 'representante_cargo', 'contacto_responsable']);

const data = { nombre_oficial: 'Laguna Salada', domicilio: 'Calle Duarte 1', representante_nombre: 'Ana Pérez', representante_cargo: 'Alcaldesa', contacto_responsable: 'secretaria@lagunasalada.gob.do' };
const tpl = 'Ayuntamiento de {{ayuntamiento.nombre_oficial}}, con domicilio en {{ ayuntamiento.domicilio }}, representado por {{ayuntamiento.representante_nombre}} ({{ayuntamiento.representante_cargo}}). Contacto: {{ayuntamiento.contacto_responsable}}.';
const ok = renderLegalDocument(tpl, data);
// El texto generado sale normalizado (termina en un salto de línea): ver tests/legal-h3-review-fixes.test.mjs.
assert.equal(ok.text, 'Ayuntamiento de Laguna Salada, con domicilio en Calle Duarte 1, representado por Ana Pérez (Alcaldesa). Contacto: secretaria@lagunasalada.gob.do.\n');
assert.deepEqual(ok.missing, []);

// Dato faltante, vacío o solo espacios: queda el marcador y se informa
const miss = renderLegalDocument(tpl, { ...data, domicilio: '   ', representante_cargo: undefined });
assert.deepEqual(miss.missing.sort(), ['domicilio', 'representante_cargo']);
assert.ok(miss.text.includes('{{ayuntamiento.domicilio}}'));

// Marcadores fuera de la lista cerrada o peligrosos: error
for (const bad of ['{{ayuntamiento.__proto__}}', '{{ayuntamiento.constructor}}', '{{otro.nombre_oficial}}', '{{nombre_oficial}}', '{{ayuntamiento.razon_social}}']) {
  assert.throws(() => renderLegalDocument(`x ${bad} y`, data), /marcador-no-permitido/, bad);
}

// Un dato no se vuelve a interpretar ni ejecuta nada
const tricky = renderLegalDocument('A {{ayuntamiento.nombre_oficial}} B {{ayuntamiento.domicilio}}', { ...data, nombre_oficial: '<script>alert(1)</script> {{ayuntamiento.domicilio}}' });
assert.equal(tricky.text, 'A <script>alert(1)</script> {{ayuntamiento.domicilio}} B Calle Duarte 1\n');
assert.deepEqual(tricky.missing, []);

// Limpieza: controles, saltos y longitud
const clean = renderLegalDocument('{{ayuntamiento.nombre_oficial}}', { ...data, nombre_oficial: 'Muni\u0000cipio\n  de   X' });
assert.equal(clean.text, 'Municipio de X\n');
assert.equal(renderLegalDocument('{{ayuntamiento.nombre_oficial}}', { ...data, nombre_oficial: 'a'.repeat(500) }).text.length, 201);

// Determinista y sin marcadores: devuelve igual
assert.deepEqual(renderLegalDocument(tpl, data), renderLegalDocument(tpl, data));
assert.equal(renderLegalDocument('sin marcadores', {}).text, 'sin marcadores\n');
console.log('legal-render ok');
