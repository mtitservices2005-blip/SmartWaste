// H6: aviso al conductor (docs/legal/aviso-conductor.md) antes de pedir la ubicación en segundo plano.
// Solo se guarda en el teléfono qué versión del aviso vio la persona; no se envía nada al servidor.
// Si el aviso cambia (DISCLOSURE_VERSION), la pantalla se vuelve a mostrar una vez.
export const DISCLOSURE_VERSION = 'aviso-conductor-0.1';
export const DISCLOSURE_KEY = 'smartwaste.driver-location-disclosure.v2';

export function createLocationDisclosure({ storage = null, privacyUrl = '' } = {}) {
  const get = () => { try { return storage?.getItem(DISCLOSURE_KEY) ?? null; } catch { return null; } };
  return {
    isAccepted: () => get() === DISCLOSURE_VERSION,
    accept: () => { try { storage?.setItem(DISCLOSURE_KEY, DISCLOSURE_VERSION); } catch { /* sin almacenamiento: se vuelve a preguntar */ } },
    privacyUrl
  };
}
