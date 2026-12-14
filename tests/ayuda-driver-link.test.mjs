// H4: la app del conductor enlaza a la ayuda empaquetada (./ayuda/index.html, relativo para funcionar sin internet).
import assert from 'node:assert/strict';
import { renderDriverToday, renderDriverAccess } from '../frontend/components/driver-screens.js';

const today = renderDriverToday({ name: 'Ana', dateText: 'x', unit: 'C-01', routes: [] });
const access = renderDriverAccess({});
for (const [name, html] of [['Hoy', today], ['Acceso', access]]) {
  assert.match(html, /<a [^>]*href="\.\/ayuda\/index\.html"[^>]*>Ayuda<\/a>/, `${name}: enlace Ayuda relativo`);
  assert.ok(!/href="\/ayuda/.test(html), `${name}: sin ruta absoluta`);
}
console.log('ayuda-driver-link ok');

// Con una ruta en curso, la ayuda no debe sacar al conductor de la app (carga otra página y detiene el seguimiento).
const enCurso = renderDriverToday({ name: 'Ana', dateText: 'x', unit: 'C-01', routes: [{ id: 'R1', routeName: 'R1', stopsCount: 3, distanceText: '1 km', slot: 'en-curso' }] });
assert.ok(!enCurso.includes('data-driver-help'), 'Hoy con ruta en curso: sin enlace Ayuda');
assert.ok(enCurso.includes('Continuar ruta'));
console.log('ayuda-driver-link en-curso ok');
