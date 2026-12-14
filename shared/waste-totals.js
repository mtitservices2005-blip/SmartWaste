// SW-134: kilos y toneladas recogidos por camión y por ruta, agrupados por semana, mes, trimestre y año. Puro (sin red ni DOM).
// Las fechas se agrupan en hora de Santo Domingo (UTC-4, sin horario de verano); la semana va de lunes a domingo.
// Las descargas anuladas no cuentan. Pesado, estimado y sin peso se mantienen separados; sin peso nunca se cuenta como 0 kg.
export const GRANULARITIES = ['week', 'month', 'quarter', 'year'];
export const GRANULARITY_LABEL = { week: 'Semana', month: 'Mes', quarter: 'Trimestre', year: 'Año' };
export const DEFAULT_COUNT = Object.freeze({ week: 8, month: 6, quarter: 4, year: 3 });

const TZ_OFFSET_MS = -4 * 3600000;
const DAY_MS = 86400000;
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const r1 = (n) => Math.round(n * 10) / 10;
const r3 = (n) => Math.round(n * 1000) / 1000;

// Inicio del periodo que contiene `date`, como medianoche local expresada en ms UTC.
function startOf(date, granularity) {
  const t = new Date(new Date(date).getTime() + TZ_OFFSET_MS);
  const y = t.getUTCFullYear(); const m = t.getUTCMonth(); const day = t.getUTCDate();
  if (granularity === 'day') return Date.UTC(y, m, day);
  if (granularity === 'week') return Date.UTC(y, m, day) - ((t.getUTCDay() + 6) % 7) * DAY_MS;
  if (granularity === 'month') return Date.UTC(y, m, 1);
  if (granularity === 'quarter') return Date.UTC(y, m - (m % 3), 1);
  return Date.UTC(y, 0, 1);
}
function shift(startMs, granularity, n) {
  const t = new Date(startMs);
  const y = t.getUTCFullYear(); const m = t.getUTCMonth();
  if (granularity === 'week') return startMs + n * 7 * DAY_MS;
  if (granularity === 'month') return Date.UTC(y, m + n, 1);
  if (granularity === 'quarter') return Date.UTC(y, m + 3 * n, 1);
  return Date.UTC(y + n, 0, 1);
}
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
function labelOf(startMs, granularity) {
  const t = new Date(startMs);
  const y = t.getUTCFullYear(); const m = t.getUTCMonth();
  if (granularity === 'week') return `Semana del ${t.getUTCDate()} ${MONTHS[m].slice(0, 3)}`;
  if (granularity === 'month') return `${MONTHS[m]} ${y}`;
  if (granularity === 'quarter') return `T${Math.floor(m / 3) + 1} ${y}`;
  return String(y);
}

const newAcc = () => ({ scale: 0, estimated: 0, count: 0, without: 0 });
function addTo(acc, source, kg) {
  acc.count += 1;
  if (source === 'scale' && Number.isFinite(kg)) acc.scale += kg;
  else if (source === 'estimated' && Number.isFinite(kg)) acc.estimated += kg;
  else acc.without += 1;
}
const toRow = (id, label, acc) => {
  const total = acc.scale + acc.estimated;
  return { id, label, scaleKg: r1(acc.scale), estimatedKg: r1(acc.estimated), totalKg: r1(total), tons: r3(total / 1000), count: acc.count, withoutWeight: acc.without };
};
const byWeight = (a, b) => b.totalKg - a.totalKg || String(a.label).localeCompare(String(b.label), 'es');
const kgOf = (d) => (d.weight_kg === null || d.weight_kg === undefined || d.weight_kg === '' ? NaN : Number(d.weight_kg));

// Suma una lista de descargas (ya filtradas por periodo): total, por camión y por ruta. Las anuladas no cuentan.
function aggregate(list, { vehicles, routes, runs, includeTests = false }) {
  const vById = new Map(vehicles.map((v) => [v.id, v]));
  const rById = new Map(routes.map((r) => [r.id, r]));
  const runById = new Map(runs.map((r) => [r.id, r]));
  const total = newAcc(); const byV = new Map(); const byR = new Map();
  for (const d of list) {
    if (d.voided_at) continue;
    // Igual que Métricas e Impacto: el peso de una corrida de prueba no cuenta salvo que se pida incluir pruebas.
    if (!includeTests && runById.get(d.route_run_id)?.is_test) continue;
    const kg = kgOf(d);
    addTo(total, d.weight_source, kg);
    const vid = d.vehicle_id ?? null;
    if (!byV.has(vid)) byV.set(vid, newAcc());
    addTo(byV.get(vid), d.weight_source, kg);
    const routeId = runById.get(d.route_run_id)?.route_id ?? null;
    if (!byR.has(routeId)) byR.set(routeId, newAcc());
    addTo(byR.get(routeId), d.weight_source, kg);
  }
  const vehicleLabel = (id) => { const v = vById.get(id); return v?.code ?? v?.unit ?? v?.name ?? 'Camión eliminado'; };
  const routeLabel = (id) => (id === null ? 'Sin ruta' : (rById.get(id)?.name ?? 'Ruta eliminada'));
  return {
    ...toRow(null, '', total),
    byVehicle: [...byV].map(([id, acc]) => toRow(id, vehicleLabel(id), acc)).sort(byWeight),
    byRoute: [...byR].map(([id, acc]) => toRow(id, routeLabel(id), acc)).sort(byWeight)
  };
}

export function buildWasteTotals({ disposals = [], runs = [], vehicles = [], routes = [], granularity = 'month', count = null, includeTests = false, now = new Date() } = {}) {
  const g = GRANULARITIES.includes(granularity) ? granularity : 'month';
  const n = Number.isInteger(count) && count > 0 ? count : DEFAULT_COUNT[g];
  const current = startOf(now, g);
  const buckets = [];
  const index = new Map();
  for (let i = n - 1; i >= 0; i--) {
    const start = shift(current, g, -i);
    const b = { key: iso(start), label: labelOf(start, g), start: iso(start), end: iso(shift(start, g, 1) - DAY_MS), items: [] };
    buckets.push(b); index.set(start, b);
  }
  for (const d of disposals) index.get(startOf(d.unloaded_at, g))?.items.push(d);
  const ctx = { vehicles, routes, runs, includeTests };
  const out = buckets.map((b) => ({ ...aggregate(b.items, ctx), id: b.key, key: b.key, label: b.label, start: b.start, end: b.end }));
  return { granularity: g, buckets: out, hasData: out.some((b) => b.count > 0) };
}

// Acumulado de la semana, el mes, el trimestre y el año en curso (para el resumen del reporte PDF).
export function buildToDate({ disposals = [], runs = [], vehicles = [], routes = [], includeTests = false, now = new Date() } = {}) {
  const pick = (granularity) => buildWasteTotals({ disposals, runs, vehicles, routes, granularity, count: 1, includeTests, now }).buckets[0];
  return { week: pick('week'), month: pick('month'), quarter: pick('quarter'), year: pick('year') };
}

// Los últimos `days` días contados como el texto del periodo de los reportes: hoy y los (days - 1) anteriores, en hora local.
export function summarizeWasteRange({ disposals = [], runs = [], vehicles = [], routes = [], days = 30, includeTests = false, now = new Date() } = {}) {
  const firstDay = startOf(now, 'day') - (Math.max(1, days) - 1) * DAY_MS;
  const fromInstant = firstDay - TZ_OFFSET_MS;
  const inRange = disposals.filter((d) => new Date(d.unloaded_at).getTime() >= fromInstant);
  return { ...aggregate(inRange, { vehicles, routes, runs, includeTests }), id: 'range', key: 'range', label: `Últimos ${days} días`, start: iso(firstDay), end: iso(startOf(now, 'day')) };
}

// Aplica a las descargas los mismos filtros de camión, ruta y conductor que usa el reporte de Métricas.
// La ruta y el conductor salen de la corrida; una descarga sin corrida no entra cuando se filtra por ellos.
export function scopeDisposals({ disposals = [], runs = [], filters = {} } = {}) {
  const { vehicleId, routeId, driverId } = filters ?? {};
  if (!vehicleId && !routeId && !driverId) return disposals;
  const runById = new Map(runs.map((r) => [r.id, r]));
  return disposals.filter((d) => {
    const r = runById.get(d.route_run_id);
    return (!vehicleId || d.vehicle_id === vehicleId) && (!routeId || r?.route_id === routeId) && (!driverId || r?.driver_id === driverId);
  });
}
