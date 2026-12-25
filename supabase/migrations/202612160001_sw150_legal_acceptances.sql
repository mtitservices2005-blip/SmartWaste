-- SW-150 (H3): registro de aceptación de los documentos legales por el administrador del ayuntamiento.
-- Migración SOLO ADITIVA. La tabla es de solo inserción: ni la app ni service_role pueden editar ni borrar (triggers).
-- Límite honesto: el propietario de la base (rol postgres) puede desactivar triggers; por eso la prueba fuerte es la
-- cadena de huellas + la copia externa (correo de constancia + copias de seguridad), verificable con verifyChain().
-- Se escribe únicamente desde la Edge Function accept-legal-documents (service_role); la app solo lee lo de su municipio.
-- Cada fila es un eslabón de una cadena de huellas por municipio: prev_hash apunta al eslabón anterior y un índice único
-- impide dos sucesores del mismo eslabón (dos aceptaciones simultáneas no bifurcan la cadena; la segunda reintenta).

create table if not exists public.legal_acceptances (
  id uuid primary key default gen_random_uuid(),
  municipality_id uuid not null references municipalities(id),
  user_id uuid not null,
  email text not null,
  signer_name text not null check (char_length(signer_name) between 3 and 120),
  signer_role text not null check (char_length(signer_role) between 1 and 80),
  document_id text not null,
  document_version text not null,
  document_sha256 text not null check (document_sha256 ~ '^[0-9a-f]{64}$'),
  template_sha256 text not null check (template_sha256 ~ '^[0-9a-f]{64}$'),
  rendered_data jsonb not null,
  accepted_at timestamptz not null default now(),
  ip text,
  user_agent text,
  auth_method text not null check (auth_method in ('password', 'google')),
  read_to_end boolean not null check (read_to_end),
  prev_hash text check (prev_hash is null or prev_hash ~ '^[0-9a-f]{64}$'),
  record_hash text not null unique check (record_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);

create unique index if not exists legal_acceptances_one_successor_idx
  on public.legal_acceptances (municipality_id, (coalesce(prev_hash, '')));
create index if not exists legal_acceptances_municipality_idx
  on public.legal_acceptances (municipality_id, document_id, accepted_at desc);

alter table public.legal_acceptances enable row level security;

revoke all on public.legal_acceptances from anon, authenticated;
grant select on public.legal_acceptances to authenticated;

drop policy if exists legal_acceptances_read_admin on public.legal_acceptances;
create policy legal_acceptances_read_admin on public.legal_acceptances for select
  using (has_municipality_role(municipality_id, array['municipal_admin']));

-- Solo inserción: UPDATE, DELETE y TRUNCATE fallan para cualquier rol.
create or replace function public.legal_acceptances_append_only() returns trigger
language plpgsql set search_path = public as $$
begin
  raise exception 'legal_acceptances_append_only' using errcode = '42501';
end $$;

drop trigger if exists legal_acceptances_no_change on public.legal_acceptances;
create trigger legal_acceptances_no_change before update or delete on public.legal_acceptances
  for each row execute function public.legal_acceptances_append_only();
drop trigger if exists legal_acceptances_no_truncate on public.legal_acceptances;
create trigger legal_acceptances_no_truncate before truncate on public.legal_acceptances
  for each statement execute function public.legal_acceptances_append_only();

-- La fecha de aceptación la pone el servidor: no puede alejarse más de 5 minutos del reloj de la base.
create or replace function public.legal_acceptances_check_time() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.accepted_at < now() - interval '5 minutes' or new.accepted_at > now() + interval '5 minutes' then
    raise exception 'legal_acceptance_time_skew' using errcode = '22023';
  end if;
  return new;
end $$;

drop trigger if exists legal_acceptances_time on public.legal_acceptances;
create trigger legal_acceptances_time before insert on public.legal_acceptances
  for each row execute function public.legal_acceptances_check_time();

-- El eslabón previo debe existir y ser del mismo municipio (service_role no puede encadenar a un eslabón inventado).
-- El primer eslabón de un municipio lleva prev_hash nulo (el índice único impide un segundo).
create or replace function public.legal_acceptances_check_prev() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.prev_hash is not null and not exists (
    select 1 from public.legal_acceptances la where la.record_hash = new.prev_hash and la.municipality_id = new.municipality_id
  ) then
    raise exception 'legal_acceptance_bad_prev' using errcode = '23503';
  end if;
  return new;
end $$;

drop trigger if exists legal_acceptances_prev on public.legal_acceptances;
create trigger legal_acceptances_prev before insert on public.legal_acceptances
  for each row execute function public.legal_acceptances_check_prev();
