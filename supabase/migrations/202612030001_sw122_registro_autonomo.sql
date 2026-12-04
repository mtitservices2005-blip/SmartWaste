-- SW-122: registro autónomo de ayuntamientos, solo por solicitud y con invitación personal.
-- Flujo: el ayuntamiento envía una solicitud (no crea cuenta) -> Master Admin la aprueba y genera un enlace de un solo uso
-- (vence en 7 días) -> el ayuntamiento abre el enlace, elige su contraseña y se crean ayuntamiento, administrador y licencia.
-- Las escrituras las hacen funciones de borde con service_role; aquí solo Master Admin LEE. Nadie más tiene acceso directo.
-- Nunca se guarda la IP en claro (solo un hash para el límite de envíos) ni el token de la invitación (solo su hash).

create table if not exists municipality_signup_requests (
  id uuid primary key default gen_random_uuid(),
  municipality_name text not null check (char_length(municipality_name) between 3 and 120),
  contact_name text not null check (char_length(contact_name) between 2 and 120),
  contact_email text not null check (char_length(contact_email) between 5 and 160),
  contact_phone text check (contact_phone is null or char_length(contact_phone) <= 40),
  contact_role text check (contact_role is null or char_length(contact_role) <= 80),
  status text not null default 'pending' check (status in ('pending','approved','rejected','completed')),
  ip_hash text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_note text,
  municipality_id uuid references municipalities(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists signup_requests_ip_idx on municipality_signup_requests (ip_hash, created_at desc);
create index if not exists signup_requests_email_idx on municipality_signup_requests (lower(contact_email), created_at desc);
create index if not exists signup_requests_status_idx on municipality_signup_requests (status, created_at desc);

create table if not exists municipality_invitations (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references municipality_signup_requests(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists signup_invitations_request_idx on municipality_invitations (request_id, created_at desc);

alter table municipality_signup_requests enable row level security;
alter table municipality_invitations enable row level security;
revoke all on municipality_signup_requests, municipality_invitations from anon, authenticated;
grant select on municipality_signup_requests, municipality_invitations to authenticated;

drop policy if exists signup_requests_read_superadmin on municipality_signup_requests;
create policy signup_requests_read_superadmin on municipality_signup_requests for select
  using (has_platform_role('mt_superadmin'));
drop policy if exists signup_invitations_read_superadmin on municipality_invitations;
create policy signup_invitations_read_superadmin on municipality_invitations for select
  using (has_platform_role('mt_superadmin'));
