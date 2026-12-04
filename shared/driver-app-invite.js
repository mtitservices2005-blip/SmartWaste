// SW-137: enlace y mensaje para que el despachador le mande al chofer la app del conductor (página /descargar).
// Nunca incluye contraseñas: la contraseña temporal, si existe, se entrega aparte.

// Dirección de la página de descarga del sitio actual.
export function driverAppLink(origin = '') {
  return `${String(origin ?? '').replace(/\/+$/, '')}/descargar`;
}

const firstName = (name) => String(name ?? '').trim().split(/\s+/)[0] ?? '';

export function driverInviteMessage({ name = '', email = '', link = '' } = {}) {
  const hi = firstName(name) ? `Hola ${firstName(name)}, ` : 'Hola, ';
  const access = String(email ?? '').trim() ? ` Entra con tu correo ${String(email).trim()}.` : '';
  return `${hi}esta es la app de SmartWaste para choferes. Descárgala aquí: ${link}.${access} Si Android pide permiso para instalarla, acéptalo.`;
}

// Teléfono dominicano de 10 dígitos (809/829/849) → se le pone el 1 del país. Sin teléfono válido, WhatsApp deja elegir contacto.
export function whatsappInviteUrl(phone, message) {
  let digits = String(phone ?? '').replace(/\D/g, '');
  if (digits.length === 10) digits = `1${digits}`;
  const text = `?text=${encodeURIComponent(message)}`;
  return digits.length >= 11 ? `https://wa.me/${digits}${text}` : `https://wa.me/${text}`;
}
