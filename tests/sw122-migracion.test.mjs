// SW-122: revisión estática de la migración del registro autónomo de ayuntamientos.
// (Las pruebas contra la base real se hacen en staging y en la CI de integración, que aplica todas las migraciones.)
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const path = 'supabase/migrations/202612030001_sw122_registro_autonomo.sql';
assert.ok(existsSync(path), 'falta la migración SW-122');
const sql = readFileSync(path, 'utf8');
const has = (re, msg) => assert.match(sql, re, msg);
const hasNot = (re, msg) => assert.doesNotMatch(sql, re, msg);

// Tablas
has(/create table if not exists municipality_signup_requests/);
has(/create table if not exists municipality_invitations/);

// Solicitudes: datos de contacto, estado acotado y huellas para el límite de envíos (nunca la IP en claro)
has(/municipality_name text not null/); has(/contact_email text not null/);
has(/status text not null default 'pending' check \(status in \('pending','approved','rejected','completed'\)\)/);
has(/ip_hash text/); hasNot(/\bip_address\b|\bip text\b/, 'no se guarda la IP en claro');

// Invitaciones: solo el hash del token, un solo uso y vencimiento
has(/token_hash text not null unique/); hasNot(/\btoken text\b/, 'nunca se guarda el token en claro');
has(/expires_at timestamptz not null/); has(/used_at timestamptz/);
has(/request_id uuid not null references municipality_signup_requests\(id\) on delete cascade/);

// RLS: activada, sin acceso anónimo ni autenticado directo; solo lectura para Master Admin (las escrituras van por funciones de borde)
has(/alter table municipality_signup_requests enable row level security/);
has(/alter table municipality_invitations enable row level security/);
has(/revoke all on municipality_signup_requests, municipality_invitations from anon, authenticated/);
has(/create policy signup_requests_read_superadmin on municipality_signup_requests for select\s+using \(has_platform_role\('mt_superadmin'\)\)/);
has(/create policy signup_invitations_read_superadmin on municipality_invitations for select\s+using \(has_platform_role\('mt_superadmin'\)\)/);
has(/grant select on municipality_signup_requests, municipality_invitations to authenticated/);
hasNot(/to anon/, 'ningún permiso para anon');

// Índices para el límite de envíos y para buscar por correo
has(/create index if not exists signup_requests_ip_idx on municipality_signup_requests \(ip_hash, created_at desc\)/);
has(/create index if not exists signup_requests_email_idx on municipality_signup_requests \(lower\(contact_email\), created_at desc\)/);

console.log('sw122-migracion ok');
