// SW-134: correcciones de la revisión del PR #159 (filtros del reporte, corridas completas, corridas de prueba).
import assert from 'node:assert/strict';
import { summarizeWasteRange, buildWasteTotals, buildToDate, scopeDisposals } from '../shared/waste-totals.js';
import { fetchRunsByIds } from '../shared/waste-disposal.js';
import { buildMetricsView } from '../shared/metrics-view.js';
import { buildRealImpact } from '../shared/impact-real.js';
import { renderMetricsReport, renderImpactReport } from '../shared/report-html.js';

const now = new Date('2026-12-09T15:00:00Z');
const vehicles = [{ id: 'v1', code: 'Camión 01', fuel_efficiency_km_per_l: 4, fuel_type: 'diesel' }, { id: 'v2', code: 'Camión 02', fuel_efficiency_km_per_l: 4, fuel_type: 'diesel' }];
const routes = [{ id: 'rA', name: 'Ruta Centro' }, { id: 'rB', name: 'Ruta Mercado' }];
const run = (id, route, vehicle, driver, extra = {}) => ({ id, route_id: route, vehicle_id: vehicle, driver_id: driver, status: 'completed', is_test: false, distance_meters: 20000, started_at: '2026-12-07T12:00:00Z', completed_at: '2026-12-07T14:00:00Z', ...extra });
const runs = [run('r1', 'rA', 'v1', 'dA'), run('r2', 'rB', 'v2', 'dB'), run('rT', 'rA', 'v1', 'dA', { is_test: true })];
const d = (id, vehicle, runId, kg) => ({ id, vehicle_id: vehicle, route_run_id: runId, unloaded_at: '2026-12-08T15:00:00Z', weight_source: 'scale', weight_kg: kg, voided_at: null });
const disposals = [d('a', 'v1', 'r1', 1000), d('b', 'v2', 'r2', 2000), d('c', 'v1', 'rT', 5000), d('e', 'v2', null, 400)];

// ---- 1. Corridas de prueba no suman (igual que el modelo de Impacto) ----
const range = summarizeWasteRange({ disposals, runs, vehicles, routes, days: 7, now });
assert.equal(range.totalKg, 3400, 'la descarga de la corrida de prueba (5000 kg) queda fuera');
assert.equal(range.count, 3);
assert.equal(summarizeWasteRange({ disposals, runs, vehicles, routes, days: 7, now, includeTests: true }).totalKg, 8400, 'con "incluir pruebas" sí cuenta');
assert.equal(buildWasteTotals({ disposals, runs, vehicles, routes, granularity: 'week', now }).buckets.at(-1).totalKg, 3400);
assert.equal(buildToDate({ disposals, runs, vehicles, routes, now }).month.totalKg, 3400);

// ---- 2. Alcance por filtros del reporte ----
const ids = (list) => list.map((x) => x.id).sort().join(',');
assert.equal(ids(scopeDisposals({ disposals, runs, filters: {} })), 'a,b,c,e', 'sin filtros no cambia nada');
assert.equal(ids(scopeDisposals({ disposals, runs, filters: { vehicleId: 'v1' } })), 'a,c');
assert.equal(ids(scopeDisposals({ disposals, runs, filters: { routeId: 'rB' } })), 'b', 'por ruta, vía la corrida');
assert.equal(ids(scopeDisposals({ disposals, runs, filters: { driverId: 'dA' } })), 'a,c', 'por conductor, vía la corrida');
assert.equal(ids(scopeDisposals({ disposals, runs, filters: { vehicleId: 'v2', routeId: 'rB' } })), 'b', 'filtros combinados');
assert.equal(ids(scopeDisposals({ disposals, runs, filters: { routeId: 'rA' } })), 'a,c', 'una descarga sin corrida no entra en un filtro de ruta');

// ---- 3. Corridas referenciadas por el historial, cargadas completas y por tandas ----
const calls = [];
const client = { from(table) { assert.equal(table, 'route_runs'); return { select: () => ({ in: (col, list) => { calls.push(list); return Promise.resolve({ data: list.map((id) => ({ id, route_id: 'rA' })), error: null }); } }) }; } };
const many = Array.from({ length: 330 }, (_, i) => `x${i}`);
const got = await fetchRunsByIds(client, [...many, 'x1', null, undefined]);
assert.equal(got.ok, true); assert.equal(got.runs.length, 330, 'sin duplicados ni vacíos');
assert.ok(calls.length >= 3 && calls.every((c) => c.length <= 150), 'tandas de hasta 150 ids');
assert.deepEqual((await fetchRunsByIds(client, [])).runs, []);
assert.equal(calls.length >= 3, true);
const bad = await fetchRunsByIds({ from: () => ({ select: () => ({ in: () => Promise.resolve({ data: null, error: { message: 'boom' } }) }) }) }, ['q']);
assert.equal(bad.ok, false);
assert.equal((await fetchRunsByIds(null, ['q'])).ok, false);

// ---- 4. El reporte rotula el alcance ----
const view = buildMetricsView({ runs, vehicles, routes, drivers: [], fuelLogs: [], period: 30, now });
const waste = { enabled: true, range, toDate: buildToDate({ disposals, runs, vehicles, routes, now }), scopeLabel: 'Camión Camión 01' };
const html = renderMetricsReport({ view, period: 30, municipalityName: 'X', rawRuns: runs, waste, now });
assert.ok(html.includes('Alcance de los kilos') && html.includes('Camión Camión 01'));
assert.ok(!renderMetricsReport({ view, period: 30, municipalityName: 'X', rawRuns: runs, waste: { ...waste, scopeLabel: '' }, now }).includes('Alcance de los kilos'));
const xss = renderMetricsReport({ view, period: 30, municipalityName: 'X', rawRuns: runs, waste: { ...waste, scopeLabel: '<b>hola</b>' }, now });
assert.ok(!xss.includes('<b>hola</b>') && xss.includes('&lt;b&gt;hola&lt;/b&gt;'));

// ---- 5. Costo por tonelada con el mismo alcance que el modelo (sin corridas de prueba) ----
const model = buildRealImpact({ runs, vehicles, routes, fuelLogs: [], costParameters: { fuelPrice: 80, operatingDays: 20 }, periodDays: 30, now });
const impact = renderImpactReport({ model, period: 30, municipalityName: 'X', priceConfigured: true, waste: { enabled: true, range, toDate: waste.toDate }, now });
assert.ok(impact.includes('Por tonelada recogida'));
assert.ok(impact.includes('3,4') || impact.includes('3.4'), 'toneladas recogidas = 3,4 t (sin los 5 t de la corrida de prueba)');

console.log('SW-134 correcciones de la revisión: OK');
