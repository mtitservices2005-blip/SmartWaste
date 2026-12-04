// SW-122: pantallas del registro autónomo. Solo pintan el modelo que reciben (todo texto va escapado).
import { escapeHtml as e } from './button.js';

const TRIAL_NOTE = 'La prueba dura 30 días e incluye 3 camiones, sin cobro ni tarjeta.';

export function renderSignupForm({ values = {}, error = '', busy = false } = {}) {
  return `<form class="signup-card" data-signup-form novalidate aria-labelledby="signupTitle">
<h1 id="signupTitle">Solicita acceso a SmartWaste</h1>
<p class="signup-lead">Cuéntanos de tu ayuntamiento. Revisamos cada solicitud y te enviamos un enlace personal para crear tu cuenta. ${e(TRIAL_NOTE)}</p>
<label>Nombre del ayuntamiento<input type="text" name="municipality_name" value="${e(values.municipality_name ?? '')}" maxlength="120" autocomplete="organization" required></label>
<label>Tu nombre<input type="text" name="contact_name" value="${e(values.contact_name ?? '')}" maxlength="120" autocomplete="name" required></label>
<label>Correo de contacto<input type="email" name="contact_email" value="${e(values.contact_email ?? '')}" maxlength="160" autocomplete="email" required></label>
<label>Teléfono (opcional)<input type="tel" name="contact_phone" value="${e(values.contact_phone ?? '')}" maxlength="40" autocomplete="tel"></label>
<label>Cargo (opcional)<input type="text" name="contact_role" value="${e(values.contact_role ?? '')}" maxlength="80" autocomplete="organization-title"></label>
<div class="signup-trap" aria-hidden="true"><label>Sitio web<input type="text" name="website" tabindex="-1" autocomplete="off" value=""></label></div>
${error ? `<p class="signup-msg signup-msg--bad" role="alert" data-signup-error>${e(error)}</p>` : ''}
<button type="submit" class="signup-btn" data-signup-submit${busy ? ' disabled' : ''}>${busy ? 'Enviando…' : 'Enviar solicitud'}</button>
<p class="signup-fine">Aún no se crea ninguna cuenta: primero revisamos tu solicitud.</p></form>`;
}

export function renderSignupSent({ email = '' } = {}) {
  return `<section class="signup-card" aria-labelledby="signupSentTitle"><h1 id="signupSentTitle">Solicitud recibida</h1>
<p>Gracias. Revisaremos tu solicitud y, si todo está en orden, te escribiremos a <b>${e(email)}</b> con tu enlace personal para crear la cuenta.</p>
<p class="signup-fine">${e(TRIAL_NOTE)}</p></section>`;
}

export function renderInvitePage({ phase = 'loading', message = '', municipalityName = '', contactName = '', email = '', error = '', busy = false, validUntil = '', trucks = 3, appUrl = '/' } = {}) {
  if (phase === 'loading') return '<section class="signup-card" role="status"><h1>Comprobando tu enlace…</h1></section>';
  if (phase === 'gone') return `<section class="signup-card" aria-labelledby="inviteGoneTitle"><h1 id="inviteGoneTitle">Enlace no disponible</h1><p class="signup-msg signup-msg--bad" role="alert">${e(message || 'Este enlace ya se usó o venció. Pide uno nuevo.')}</p></section>`;
  if (phase === 'done') {
    return `<section class="signup-card" aria-labelledby="inviteDoneTitle"><h1 id="inviteDoneTitle">¡Tu cuenta está lista!</h1>
<p><b>${e(municipalityName)}</b> ya está en SmartWaste con una prueba de ${e(trucks)} camiones${validUntil ? ` hasta el ${e(validUntil)}` : ''}.</p>
<p>Entra con <b>${e(email)}</b> y la contraseña que acabas de elegir.</p>
<a class="signup-btn" href="${e(appUrl)}">Entrar a SmartWaste</a></section>`;
  }
  return `<form class="signup-card" data-invite-form novalidate aria-labelledby="inviteTitle">
<h1 id="inviteTitle">Crea tu cuenta de SmartWaste</h1>
<p class="signup-lead">${contactName ? `Hola, ${e(contactName)}. ` : ''}Tu solicitud fue aprobada. Confirma el nombre oficial y elige tu contraseña. ${e(TRIAL_NOTE)}</p>
<label>Nombre oficial del ayuntamiento<input type="text" name="municipality_name" value="${e(municipalityName)}" maxlength="120" required></label>
<p class="signup-fine">Tu usuario será <b>${e(email)}</b>.</p>
<label>Contraseña (mínimo 10 caracteres)<input type="password" name="password" minlength="10" maxlength="72" autocomplete="new-password" required></label>
<label>Repite la contraseña<input type="password" name="confirm" minlength="10" maxlength="72" autocomplete="new-password" required></label>
${error ? `<p class="signup-msg signup-msg--bad" role="alert" data-signup-error>${e(error)}</p>` : ''}
<button type="submit" class="signup-btn" data-invite-submit${busy ? ' disabled' : ''}>${busy ? 'Creando tu cuenta…' : 'Crear mi cuenta'}</button></form>`;
}

const STATUS_LABEL = { pending: 'Pendiente', approved: 'Aprobada · esperando que use su enlace', rejected: 'Rechazada', completed: 'Completada · ayuntamiento creado' };

export function renderSignupRequests({ requests = [], link = null, busyId = '', message = '' } = {}) {
  if (!requests.length) return '<p class="demo" data-signup-empty>Sin solicitudes de acceso por ahora.</p>';
  const cards = requests.map((r) => {
    const open = r.status === 'pending' || r.status === 'approved';
    const busy = busyId === r.id;
    const contact = [r.contact_name, r.contact_role].filter(Boolean).map(e).join(' · ');
    const reach = [r.contact_email, r.contact_phone].filter(Boolean).map(e).join(' · ');
    const linkBlock = link && link.requestId === r.id
      ? `<div class="signup-link" role="status"><p>Enlace personal (vence el ${e(String(link.expiresAt ?? '').slice(0, 10))}). <b>Solo se muestra ahora</b>: cópialo y envíaselo por un canal de confianza.</p><input type="text" readonly value="${e(link.url)}" data-signup-link aria-label="Enlace de invitación"><button type="button" class="btn-primary" data-signup-copy>Copiar enlace</button><span class="profile-msg" role="status" data-signup-copy-status></span></div>`
      : '';
    return `<article class="card" data-signup-request="${e(r.id)}"><h4>${e(r.municipality_name)}</h4>
<p>${contact}</p><p>${reach}</p><p class="demo">${e(STATUS_LABEL[r.status] ?? r.status)} · ${e(String(r.created_at ?? '').slice(0, 10))}${r.review_note ? ` · Nota: ${e(r.review_note)}` : ''}</p>
${open ? `<div class="controls"><button type="button" class="btn-primary" data-signup-approve="${e(r.id)}"${busy ? ' disabled' : ''}>${r.status === 'approved' ? 'Generar enlace nuevo' : 'Aprobar y generar enlace'}</button><button type="button" class="btn-secondary" data-signup-reject="${e(r.id)}"${busy ? ' disabled' : ''}>Rechazar</button></div>` : ''}
${linkBlock}</article>`;
  }).join('');
  return `${message ? `<p class="profile-msg" role="status" data-signup-message>${e(message)}</p>` : ''}${cards}`;
}
