// SW-134: panel "Recogido por periodo" (Operaciones → Peso y destino). Solo pinta el modelo que recibe
// (shared/waste-totals.js); las acciones son data-attributes que app.js delega. Todo texto externo se escapa.
import { escapeHtml as e } from './button.js';
// Los componentes solo importan de ./ : las etiquetas llegan en `ui` ({ GRANULARITIES, GRANULARITY_LABEL }).

const num = (v, digits) => Number(v).toLocaleString('es-DO', { maximumFractionDigits: digits });
// Sin ningún dato con peso se muestra un guion, nunca un 0 que parezca medido.
const hasWeight = (row) => row.count - row.withoutWeight > 0;
const kg = (row, v) => (hasWeight(row) ? num(v, 1) : '—');
const tons = (row) => (hasWeight(row) ? num(row.tons, 3) : '—');

function rowsTable(title, rows, nameHead) {
  if (!rows.length) return '';
  return `<h4>${e(title)}</h4><table class="sw-disp__table"><thead><tr><th>${e(nameHead)}</th><th>Descargas</th><th>Pesado (kg)</th><th>Estimado (kg)</th><th>Total (kg)</th><th>Toneladas</th><th>Sin peso</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${e(r.label)}</td><td>${r.count}</td><td>${r.scaleKg > 0 ? num(r.scaleKg, 1) : '—'}</td><td>${r.estimatedKg > 0 ? num(r.estimatedKg, 1) : '—'}</td><td>${kg(r, r.totalKg)}</td><td>${tons(r)}</td><td>${r.withoutWeight || '—'}</td></tr>`).join('')}</tbody></table>`;
}

export function renderWasteTotals({ ui, totals = null, granularity = 'month', selectedKey = null } = {}) {
  if (!totals || !ui) return '';
  const { GRANULARITIES, GRANULARITY_LABEL } = ui;
  const buttons = GRANULARITIES.map((g) => `<button type="button" class="sw-waste__btn${g === granularity ? ' is-active' : ''}" data-waste-granularity="${g}" aria-pressed="${g === granularity ? 'true' : 'false'}">${e(GRANULARITY_LABEL[g])}</button>`).join('');
  const head = `<section class="sw-disp__totals" aria-label="Recogido por periodo"><h3>Recogido por periodo</h3><div class="sw-waste__acts" role="group" aria-label="Agrupar por">${buttons}</div>`;
  if (!totals.hasData) return `${head}<p class="demo">Todavía no hay descargas registradas en este rango. Cuando se registren, aquí verás los kilos y toneladas por periodo, camión y ruta.</p></section>`;
  const newestFirst = [...totals.buckets].reverse();
  const selected = totals.buckets.find((b) => b.key === selectedKey) ?? totals.buckets[totals.buckets.length - 1];
  const trend = `<table class="sw-disp__table"><thead><tr><th>Periodo</th><th>Descargas</th><th>Pesado (kg)</th><th>Estimado (kg)</th><th>Total (kg)</th><th>Toneladas</th><th>Sin peso</th></tr></thead><tbody>${newestFirst.map((b) => `<tr${b.key === selected.key ? ' class="selected"' : ''}><td><button type="button" class="sw-waste__btn" data-waste-bucket="${e(b.key)}" aria-pressed="${b.key === selected.key ? 'true' : 'false'}">${e(b.label)}</button></td><td>${b.count || '—'}</td><td>${b.scaleKg > 0 ? num(b.scaleKg, 1) : '—'}</td><td>${b.estimatedKg > 0 ? num(b.estimatedKg, 1) : '—'}</td><td>${kg(b, b.totalKg)}</td><td>${tons(b)}</td><td>${b.withoutWeight || '—'}</td></tr>`).join('')}</tbody></table>`;
  const detail = `${rowsTable(`Por camión · ${selected.label}`, selected.byVehicle, 'Camión')}${rowsTable(`Por ruta · ${selected.label}`, selected.byRoute, 'Ruta')}`;
  return `${head}${trend}${detail}<p class="demo">Pesado es lo medido con báscula; estimado sale del nivel de llenado y la capacidad configurada. Las descargas sin peso se cuentan aparte, y las anuladas no suman. Una descarga sin corrida cuenta para su camión pero aparece como "Sin ruta".</p></section>`;
}
