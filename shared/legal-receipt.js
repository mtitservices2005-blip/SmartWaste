// SW-150 (H3): constancia de aceptación imprimible. HTML autocontenido (sin scripts), todo valor escapado.
// La verificación real es la cadena de huellas en legal_acceptances; esto es la copia legible para el ayuntamiento.

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function longDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('es-DO', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Santo_Domingo' }).format(date);
}

export function buildReceiptHtml({ records, documents = [] } = {}) {
  if (!Array.isArray(records) || records.length === 0) throw new Error('constancia-vacia');
  const first = records[0];
  const title = (id) => documents.find((d) => d?.id === id)?.titulo ?? id;
  const rows = records.map((r) => `<tr>
      <td>${esc(title(r.document_id))}<br><small>versión ${esc(r.document_version)}</small></td>
      <td><code>${esc(r.template_sha256)}</code></td>
      <td><code>${esc(r.document_sha256)}</code></td>
      <td><code>${esc(r.record_hash)}</code></td>
    </tr>`).join('');
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Constancia de aceptación · SmartWaste</title>
<style>
body{font:14px/1.5 system-ui,sans-serif;max-width:50rem;margin:2rem auto;padding:0 1rem;color:#111}
h1{font-size:1.4rem} table{border-collapse:collapse;width:100%} td,th{border:1px solid #999;padding:.4rem;vertical-align:top;text-align:left}
code{font-size:.7rem;word-break:break-all} dt{font-weight:700} dd{margin:0 0 .5rem}
@media print{body{margin:0}}
</style></head><body>
<h1>Constancia de aceptación de documentos legales</h1>
<p>SmartWaste · MT IT Services</p>
<dl>
<dt>Ayuntamiento</dt><dd>${esc(first.rendered_data?.nombre_oficial)}</dd>
<dt>Aceptó</dt><dd>${esc(first.signer_name)}, ${esc(first.signer_role)} (${esc(first.email)})</dd>
<dt>Fecha</dt><dd>${esc(longDate(first.accepted_at))}<br><small>${esc(first.accepted_at)} (UTC)</small></dd>
<dt>Cómo confirmó su identidad</dt><dd>${first.auth_method === 'google' ? 'Con su cuenta de Google' : 'Con su contraseña'}</dd>
</dl>
<h2>Documentos aceptados</h2>
<table><thead><tr><th>Documento</th><th>Huella de la plantilla</th><th>Huella del texto que leyó</th><th>Huella del registro</th></tr></thead><tbody>${rows}</tbody></table>
<p><small>Cada huella es un SHA-256. La huella del registro incluye la del registro anterior: si alguien cambiara un registro, la cadena dejaría de coincidir. MT IT Services conserva el texto exacto que se mostró.</small></p>
</body></html>`;
}
