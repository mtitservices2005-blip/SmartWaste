// SW-150 (H3): correo de constancia por Resend. Mejor esfuerzo: un fallo del correo nunca deshace la aceptación guardada.
import { buildReceiptHtml } from './legal-receipt.js';

const RESEND_URL = 'https://api.resend.com/emails';

export function buildReceiptEmail({ records, documents = [], from, to }) {
  const html = buildReceiptHtml({ records, documents }); // lanza constancia-vacia
  const seen = new Set();
  const recipients = [];
  for (const raw of Array.isArray(to) ? to : []) {
    const address = String(raw ?? '').trim();
    if (!address || seen.has(address.toLowerCase())) continue;
    seen.add(address.toLowerCase());
    recipients.push(address);
  }
  if (!recipients.length) throw new Error('sin-destinatarios');
  const name = String(records[0].rendered_data?.nombre_oficial ?? '').replace(/[\r\n]+/g, ' ').trim();
  return { from, to: recipients, subject: `Constancia de aceptación de documentos legales${name ? ` — ${name}` : ''}`, html };
}

export async function sendViaResend({ fetchImpl = globalThis.fetch, apiKey, message }) {
  if (!apiKey) return { ok: false, status: 0, skipped: true };
  try {
    const res = await fetchImpl(RESEND_URL, { method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify(message) });
    return { ok: Boolean(res.ok), status: res.status };
  } catch { return { ok: false, status: 0 }; }
}
