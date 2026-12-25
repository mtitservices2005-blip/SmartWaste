// H3 / Tarea 0, paso 5: "Datos del ayuntamiento" guarda los datos que se insertan en los documentos legales.
import assert from 'node:assert/strict';
import { normalizeProfile, EMPTY_PROFILE, legalDataFromProfile, isProfileConfigured } from '../shared/municipality-profile.js';
import { LEGAL_FIELDS } from '../shared/legal-render.js';
import { renderProfileForm } from '../frontend/components/municipality-profile-screen.js';

const p = normalizeProfile({ officialName: ' Laguna  Salada ', address: 'Calle Duarte 1', legalRepName: 'Ana Pérez', legalRepRole: 'Alcaldesa', legalContact: 'privacidad@lagunasalada.gob.do', cedula: '001-0000000-0' });
assert.equal(p.legalRepName, 'Ana Pérez');
assert.equal(p.legalRepRole, 'Alcaldesa');
assert.equal(p.legalContact, 'privacidad@lagunasalada.gob.do');
assert.ok(!('cedula' in p), 'no se guarda la cédula (minimización)');
assert.equal(p.legalRepName.length <= 80 && p.legalContact.length <= 160, true);

assert.deepEqual(legalDataFromProfile(p), { nombre_oficial: 'Laguna Salada', domicilio: 'Calle Duarte 1', representante_nombre: 'Ana Pérez', representante_cargo: 'Alcaldesa', contacto_responsable: 'privacidad@lagunasalada.gob.do' });
assert.deepEqual(Object.keys(legalDataFromProfile(p)), LEGAL_FIELDS);
assert.deepEqual(Object.values(legalDataFromProfile(null)), ['', '', '', '', ''], 'sin perfil: todo vacío, nunca revienta');

assert.equal(EMPTY_PROFILE.legalRepName, '');
assert.equal(isProfileConfigured({ legalContact: 'x@y.do' }), true);

const html = renderProfileForm({ draft: p });
for (const f of ['legalRepName', 'legalRepRole', 'legalContact']) assert.match(html, new RegExp(`data-profile-field="${f}"`), f);
assert.match(html, /Representante legal/);
const xss = renderProfileForm({ draft: { ...p, legalRepName: '"><script>x</script>' } });
assert.ok(!xss.includes('<script>x</script>'), 'se escapa');
console.log('legal-profile-fields ok');
