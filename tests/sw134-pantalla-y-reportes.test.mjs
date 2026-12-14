// SW-134: historial de descargas, panel "Recogido por periodo" y secciones de kilos en los reportes PDF.
import assert from 'node:assert/strict';
import { summarizeWasteRange, buildWasteTotals, GRANULARITY_LABEL, GRANULARITIES } from '../shared/waste-totals.js';
import { fetchDisposalHistory, formatKg } from '../shared/waste-disposal.js';
import { renderWasteTotals } from '../frontend/components/waste-totals-screen.js';
import { buildMetricsView } from '../shared/metrics-view.js';
import { buildRealImpact } from '../shared/impact-real.js';
import { renderMetricsReport, renderImpactReport } from '../shared/report-html.js';

const now = new Date('2026-12-09T15:00:00Z');
const vehicles = [{ id: 'v1', code: 'SW-LS-01', fuel_efficiency_km_per_l: 4, fuel_type: 'diesel' }, { id: 'v2', code: 'SW <02>' }];
const routes = [{ id: 'rA', name: 'Ruta <Centro>' }, { id: 'rB', name: 'Ruta Mercado' }];
const runs = [
  { id: 'r1', route_id: 'rA', vehicle_id: 'v1', driver_id: null, status: 'completed', is_test: false, distance_meters: 20000, started_at: '2026-12-07T12:00:00Z', completed_at: '2026-12-07T14:00:00Z' },
  { id: 'r2', route_id: 'rB', vehicle_id: 'v2', driver_id: null, status: 'completed', is_test: false, distance_meters: 10000, started_at: '2026-12-02T12:00:00Z', completed_at: '2026-12-02T14:00:00Z' }
];
const d = (id, vehicle, run, at, source, kg, extra = {}) => ({ id, vehicle_id: vehicle, route_run_id: run, unloaded_at: at, weight_source: source, weight_kg: kg, voided_at: null, ...extra });
const disposals = [
  d('d1', 'v1', 'r1', '2026-12-07T13:00:00Z', 'scale', 5000),
  d('d2', 'v1', 'r1', '2026-12-08T15:00:00Z', 'estimated', 3000),
  d('d3', 'v2', 'r2', '2026-12-02T15:00:00Z', 'scale', 4200),
  d('d4', 'v2', null, '2026-11-20T15:00:00Z', 'scale', 6000),
  d('d8', 'v2', null, '2026-12-08T16:00:00Z', 'none', null)
];

// ---- Rango libre (el periodo del reporte son los últimos N días) ----
const r7 = summarizeWasteRange({ disposals, runs, vehicles, routes, days: 7, now });
// "Últimos 7 días" = del 3 al 9 de dic (igual que el texto del periodo del reporte): d3 (2 dic) queda fuera.
assert.equal(r7.totalKg, 8000); assert.equal(r7.count, 3);
const r30 = summarizeWasteRange({ disposals, runs, vehicles, routes, days: 30, now });
// 30 días = del 10 nov al 9 dic: entra también d4 (20 nov).
assert.equal(r30.totalKg, 18200); assert.equal(r30.tons, 18.2); assert.equal(r30.count, 5);
assert.equal(r30.byRoute.find((r) => r.id === 'rA').totalKg, 8000);
assert.equal(r30.byVehicle.find((r) => r.id === 'v2').totalKg, 10200);
assert.equal(r30.byVehicle.find((r) => r.id === 'v2').withoutWeight, 1);
const none = summarizeWasteRange({ disposals: [], runs, vehicles, routes, days: 30, now });
assert.equal(none.count, 0); assert.equal(none.totalKg, 0);

// ---- Carga del historial con páginas ----
const rowsOf = (n) => Array.from({ length: n }, (_, i) => ({ id: `x${i}`, unloaded_at: '2026-12-01T00:00:00Z', weight_source: 'scale', weight_kg: 1 }));
const clientOf = (rows, calls = []) => ({ from: (table) => { calls.push(table); const q = { select() { return q; }, is() { return q; }, gte(c, v) { calls.push(`gte:${c}`); return q; }, order() { return q; }, range(a, b) { calls.push(`range:${a}-${b}`); return Promise.resolve({ data: rows.slice(a, b + 1), error: null }); } }; return q; } });
const calls = [];
let h = await fetchDisposalHistory(clientOf(rowsOf(2500), calls), { pageSize: 1000, now });
assert.equal(h.ok, true); assert.equal(h.disposals.length, 2500); assert.equal(h.truncated, false);
assert.ok(calls.includes('range:0-999') && calls.includes('range:2000-2999') && calls.includes('waste_disposals') && calls.includes('gte:unloaded_at'));
h = await fetchDisposalHistory(clientOf(rowsOf(2500)), { pageSize: 1000, maxRows: 2000, now });
assert.equal(h.disposals.length, 2000); assert.equal(h.truncated, true, 'si se topa el límite lo dice, no lo esconde');
h = await fetchDisposalHistory({ from: () => ({ select() { return this; }, is() { return this; }, gte() { return this; }, order() { return this; }, range() { return Promise.resolve({ data: null, error: { message: 'fetch failed' } }); } }) }, { now });
assert.equal(h.ok, false); assert.match(h.message, /Sin conexión/);
assert.equal((await fetchDisposalHistory(null)).ok, false);

// ---- Panel "Recogido por periodo" ----
const ui = { GRANULARITIES, GRANULARITY_LABEL, formatKg };
const totals = buildWasteTotals({ disposals, runs, vehicles, routes, granularity: 'week', now });
let html = renderWasteTotals({ ui, totals, granularity: 'week' });
for (const w of ['Recogido por periodo', 'Semana', 'Mes', 'Trimestre', 'Año', 'Por camión', 'Por ruta', 'Semana del 7 dic', 'Toneladas', 'Pesado', 'Estimado', 'Sin ruta']) assert.ok(html.includes(w), w);
assert.match(html, /data-waste-granularity="week"[^>]*aria-pressed="true"/);
assert.match(html, /data-waste-granularity="month"[^>]*aria-pressed="false"/);
assert.ok(html.includes('Ruta &lt;Centro&gt;') && html.includes('SW &lt;02&gt;') && !html.includes('Ruta <Centro>'), 'escapa los nombres');
assert.ok(html.includes('data-waste-bucket="2026-12-07"'), 'cada periodo se puede elegir');
// Un periodo se elige: el detalle por camión y ruta cambia
const picked = renderWasteTotals({ ui, totals, granularity: 'week', selectedKey: '2026-11-30' });
assert.ok(picked.includes('Semana del 30 nov') && picked.includes('4.200') || picked.includes('4,200') || picked.includes('4200'), 'detalle de la semana elegida');
// Sin peso no se pinta como 0
assert.ok(/—/.test(html), 'las descargas sin peso muestran guion');
// Sin datos: mensaje, no tabla de ceros
const empty = renderWasteTotals({ ui, totals: buildWasteTotals({ disposals: [], runs, vehicles, routes, granularity: 'month', now }), granularity: 'month' });
assert.ok(empty.includes('Todavía no hay descargas') && !empty.includes('<table'));
assert.equal(renderWasteTotals({ ui, totals: null }), '');

// ---- Reporte de Métricas con kilos ----
const view = buildMetricsView({ runs, vehicles, routes, drivers: [], fuelLogs: [], period: 30, now });
const range = summarizeWasteRange({ disposals, runs, vehicles, routes, days: 30, now });
const toDate = { week: buildWasteTotals({ disposals, runs, vehicles, routes, granularity: 'week', count: 1, now }).buckets[0], month: buildWasteTotals({ disposals, runs, vehicles, routes, granularity: 'month', count: 1, now }).buckets[0], quarter: buildWasteTotals({ disposals, runs, vehicles, routes, granularity: 'quarter', count: 1, now }).buckets[0], year: buildWasteTotals({ disposals, runs, vehicles, routes, granularity: 'year', count: 1, now }).buckets[0] };
const waste = { enabled: true, range, toDate };
const mh = renderMetricsReport({ view, period: 30, municipalityName: 'Laguna Salada', rawRuns: runs, waste, now });
for (const w of ['Desechos recogidos', 'Acumulado', 'Semana en curso', 'Mes en curso', 'Trimestre en curso', 'Año en curso', 'Pesado con báscula', 'Estimado por llenado', 'sin peso', 'Toneladas']) assert.ok(mh.includes(w), w);
assert.ok(mh.includes('Ruta &lt;Centro&gt;') && mh.includes('SW &lt;02&gt;'), 'escapa en el PDF');
// Apagado o sin datos: el reporte queda como estaba, sin sección de kilos ni ceros inventados
for (const off of [null, undefined, { enabled: false, range, toDate }, { enabled: true, range: none, toDate }]) {
  const base = renderMetricsReport({ view, period: 30, municipalityName: 'Laguna Salada', rawRuns: runs, waste: off, now });
  assert.ok(!base.includes('Desechos recogidos'), 'sin sección cuando está apagado o vacío');
}

// ---- Reporte de Impacto con costo y CO₂ por tonelada ----
const model = buildRealImpact({ runs, vehicles, routes, fuelLogs: [], costParameters: { fuelPrice: 80, operatingDays: 20 }, periodDays: 30, now });
const ih = renderImpactReport({ model, period: 30, municipalityName: 'Laguna Salada', priceConfigured: true, waste, now });
for (const w of ['Por tonelada recogida', 'Costo de combustible por tonelada', 'CO₂ por tonelada']) assert.ok(ih.includes(w), w);
const noWeightOnly = summarizeWasteRange({ disposals: [d('s', 'v1', 'r1', '2026-12-08T15:00:00Z', 'none', null)], runs, vehicles, routes, days: 30, now });
const ih2 = renderImpactReport({ model, period: 30, municipalityName: 'Laguna Salada', priceConfigured: true, waste: { enabled: true, range: noWeightOnly, toDate }, now });
assert.ok(!ih2.includes('Por tonelada recogida'), 'sin kilos no hay costo por tonelada');
assert.ok(!renderImpactReport({ model, period: 30, municipalityName: 'Laguna Salada', priceConfigured: true, now }).includes('Por tonelada recogida'));

console.log('SW-134 pantalla y reportes: OK');
