// SW-134: kilos y toneladas recogidos por camión y por ruta, agrupados por semana, mes, trimestre y año.
import assert from 'node:assert/strict';
import { buildWasteTotals, buildToDate, GRANULARITIES } from '../shared/waste-totals.js';

// Miércoles 9 de diciembre de 2026 (hora de Santo Domingo, UTC-4 sin horario de verano).
const now = new Date('2026-12-09T15:00:00Z');
const vehicles = [{ id: 'v1', code: 'SW-LS-01' }, { id: 'v2', code: 'SW-LS-02' }];
const routes = [{ id: 'rA', name: 'Ruta Centro' }, { id: 'rB', name: 'Ruta Mercado' }];
const runs = [{ id: 'r1', route_id: 'rA' }, { id: 'r2', route_id: 'rB' }];
const d = (id, vehicle, run, at, source, kg, extra = {}) => ({ id, vehicle_id: vehicle, route_run_id: run, unloaded_at: at, weight_source: source, weight_kg: kg, voided_at: null, ...extra });
const disposals = [
  d('d1', 'v1', 'r1', '2026-12-07T13:00:00Z', 'scale', 5000),
  d('d2', 'v1', 'r1', '2026-12-08T15:00:00Z', 'estimated', 3000),
  d('d3', 'v2', 'r2', '2026-12-02T15:00:00Z', 'scale', 4200),
  d('d4', 'v2', null, '2026-11-20T15:00:00Z', 'scale', 6000),
  d('d5', 'v1', 'r1', '2026-09-15T15:00:00Z', 'scale', 7000),
  d('d6', 'v1', null, '2025-12-20T15:00:00Z', 'scale', 1000),
  d('d7', 'v1', 'r1', '2026-12-07T14:00:00Z', 'scale', 5000, { voided_at: '2026-12-07T20:00:00Z' }),
  d('d8', 'v2', null, '2026-12-08T16:00:00Z', 'none', null),
  // 1 dic 02:00 UTC = 30 nov 22:00 en Santo Domingo: cuenta en noviembre y en la semana que empieza el lunes 30 nov.
  d('d9', 'v1', null, '2026-12-01T02:00:00Z', 'scale', 100)
];
const base = { disposals, runs, vehicles, routes, now };
const last = (r) => r.buckets[r.buckets.length - 1];
const prev = (r) => r.buckets[r.buckets.length - 2];

assert.deepEqual(GRANULARITIES, ['week', 'month', 'quarter', 'year']);

// Semana (lunes a domingo): la actual es del lunes 7 al domingo 13 de diciembre.
let w = buildWasteTotals({ ...base, granularity: 'week' });
assert.equal(w.buckets.length, 8);
assert.equal(last(w).scaleKg, 5000); assert.equal(last(w).estimatedKg, 3000);
assert.equal(last(w).totalKg, 8000); assert.equal(last(w).tons, 8);
assert.equal(last(w).count, 3); assert.equal(last(w).withoutWeight, 1);
assert.equal(prev(w).totalKg, 4300); assert.equal(prev(w).count, 2, 'la descarga del 30 nov 22:00 local cae en la semana del 30 nov');

// La anulada no cuenta, en ninguna parte.
assert.ok(!w.buckets.some((b) => b.byVehicle.some((r) => r.totalKg === 10000)), 'la anulada no suma');

// Mes
let m = buildWasteTotals({ ...base, granularity: 'month' });
assert.equal(m.buckets.length, 6);
assert.equal(last(m).totalKg, 12200); assert.equal(last(m).tons, 12.2); assert.equal(last(m).count, 4);
assert.equal(prev(m).totalKg, 6100, 'noviembre: 6,000 + 100 (la del 30 nov a las 22:00)');

// Trimestre
let q = buildWasteTotals({ ...base, granularity: 'quarter' });
assert.equal(q.buckets.length, 4);
assert.equal(last(q).totalKg, 18300); assert.equal(prev(q).totalKg, 7000);

// Año
let y = buildWasteTotals({ ...base, granularity: 'year' });
assert.equal(y.buckets.length, 3);
assert.equal(last(y).totalKg, 25300); assert.equal(prev(y).totalKg, 1000);
assert.equal(y.buckets[0].count, 0, 'los periodos sin descargas aparecen en cero, no se omiten');

// Etiquetas
assert.equal(last(y).label, '2026');
assert.equal(last(q).label, 'T4 2026');
assert.equal(last(m).label, 'diciembre 2026');
assert.equal(last(w).label, 'Semana del 7 dic');

// Por camión en el mes de diciembre
const byV = Object.fromEntries(last(m).byVehicle.map((r) => [r.id, r]));
assert.equal(byV.v1.totalKg, 8000); assert.equal(byV.v1.label, 'SW-LS-01'); assert.equal(byV.v1.count, 2);
assert.equal(byV.v2.totalKg, 4200); assert.equal(byV.v2.withoutWeight, 1, 'una descarga sin peso se cuenta aparte, no como 0 kg');
assert.equal(last(m).byVehicle[0].id, 'v1', 'ordenados de mayor a menor');

// Por ruta: la ruta sale de la corrida; sin corrida va a "Sin ruta" (cuenta para el camión, no para una ruta).
const byR = Object.fromEntries(last(m).byRoute.map((r) => [r.id ?? 'none', r]));
assert.equal(byR.rA.totalKg, 8000); assert.equal(byR.rA.label, 'Ruta Centro');
assert.equal(byR.rB.totalKg, 4200);
assert.equal(byR.none.label, 'Sin ruta'); assert.equal(byR.none.totalKg, 0); assert.equal(byR.none.withoutWeight, 1);

// Pesado, estimado y sin peso nunca se mezclan en silencio
assert.equal(byV.v1.scaleKg, 5000); assert.equal(byV.v1.estimatedKg, 3000);

// Toneladas redondeadas a 3 decimales; kilos a 1
const odd = buildWasteTotals({ disposals: [d('x', 'v1', null, '2026-12-08T15:00:00Z', 'scale', 1234.56)], runs, vehicles, routes, now, granularity: 'month' });
assert.equal(last(odd).totalKg, 1234.6); assert.equal(last(odd).tons, 1.235);

// Sin descargas: todo en cero y hasData falso (la pantalla no inventa cifras)
const none = buildWasteTotals({ disposals: [], runs, vehicles, routes, now, granularity: 'month' });
assert.equal(none.hasData, false); assert.equal(last(none).totalKg, 0); assert.equal(last(none).count, 0);
assert.equal(w.hasData, true);

// Camión o ruta que ya no existe: no rompe y queda rotulado
const ghost = buildWasteTotals({ disposals: [d('g', 'v9', 'r9', '2026-12-08T15:00:00Z', 'scale', 10)], runs, vehicles, routes, now, granularity: 'month' });
assert.equal(last(ghost).byVehicle[0].label, 'Camión eliminado');
assert.equal(last(ghost).byRoute[0].label, 'Sin ruta');

// Acumulado al día de hoy (para el reporte PDF): semana, mes, trimestre y año actuales
const td = buildToDate(base);
assert.equal(td.week.totalKg, 8000); assert.equal(td.month.totalKg, 12200);
assert.equal(td.quarter.totalKg, 18300); assert.equal(td.year.totalKg, 25300);
assert.equal(td.year.byVehicle.find((r) => r.id === 'v1').totalKg, 8000 + 7000 + 100);

console.log('SW-134 kilos por periodo: OK');
