// SW-134: arranque guiado del ayuntamiento nuevo. Lógica pura (sin DOM ni red): orden de los pasos, validación de los datos
// que antes se pedían después en "Primeros pasos" y mensajes de error sin lenguaje técnico.
import { validateProfile } from './municipality-profile.js';
import { pricePerGallonToPerLiter } from './fuel-units.js';

export const ONBOARDING_STEPS = [
  { id: 'ayuntamiento', label: 'Ayuntamiento' },
  { id: 'costos', label: 'Costos' },
  { id: 'camion', label: 'Camión' },
  { id: 'chofer', label: 'Chofer' },
  { id: 'ruta', label: 'Primera ruta' }
];

export function currentOnboardingStep({ profileDone = false, costsDone = false, vehicle = null, driver = null } = {}) {
  if (!profileDone) return 'ayuntamiento';
  if (!costsDone) return 'costos';
  if (!vehicle) return 'camion';
  if (!driver) return 'chofer';
  return 'ruta';
}

export function validateOnboardingProfile(input = {}) {
  const check = validateProfile({ officialName: input.officialName, email: input.email, phone: input.phone, address: input.address, signers: [] });
  return { valid: check.valid, errors: check.errors, profile: check.profile };
}

const num = (v) => (String(v ?? '').trim() === '' ? NaN : Number(String(v).replace(',', '.')));

// El precio se escribe por galón (como en todo el sistema) y se guarda por litro.
export function validateOnboardingCosts({ fuelPricePerGallon, operatingDays, hourlyCost } = {}) {
  const errors = [];
  const price = num(fuelPricePerGallon);
  const days = num(operatingDays);
  const hour = num(hourlyCost);
  if (!(price > 0)) errors.push('Escribe el precio del combustible por galón (un número mayor que 0).');
  if (!Number.isInteger(days) || days < 1 || days > 31) errors.push('Los días de operación por mes deben ser un número entre 1 y 31.');
  if (!(hour > 0)) errors.push('Escribe el costo de operación por hora (un número mayor que 0).');
  if (errors.length) return { valid: false, errors };
  return { valid: true, errors, values: { fuelPrice: pricePerGallonToPerLiter(price), operatingDays: days, hourlyCost: hour } };
}

// Traduce lo que devuelve el servicio a un mensaje que una persona del ayuntamiento pueda entender y resolver.
export function friendlySaveError(raw) {
  const m = String(raw ?? '').toLowerCase();
  if (/duplicate|already exists|unique/.test(m)) return 'Ya existe un registro con ese nombre o código. Usa otro.';
  if (/jwt|expired|401|invalid or expired|not authenticated/.test(m)) return 'Tu sesión venció. Entra de nuevo e inténtalo otra vez.';
  if (/permission|denied|403|not authorized|forbidden|row-level/.test(m)) return 'Tu cuenta no tiene permiso para guardar esto. Avisa a quien administra la plataforma.';
  if (/fetch|network|failed to send|timeout|offline/.test(m)) return 'No hay conexión con el servicio. Revisa tu internet e inténtalo de nuevo.';
  return 'No se pudo guardar. Inténtalo de nuevo en unos minutos.';
}
