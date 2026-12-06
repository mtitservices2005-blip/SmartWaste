-- SW-139 (auditoría de seguridad A1): proteger el enlace drivers.profile_id.
-- Problema: la política tenant_update_staff deja a admin/supervisor/despachador modificar cualquier columna de
-- drivers, incluida profile_id, que solo tiene una FK a profiles. Con ese UUID apuntando a otro usuario, la función
-- resend-driver-invite (service_role) reiniciaba la contraseña de ese usuario.
-- Regla: profile_id solo cambia desde el backend (service_role / SQL directo: sin auth.uid()), y solo hacia un
-- usuario con membresía activa de chofer en el mismo ayuntamiento. Desde una sesión de usuario no se puede enlazar,
-- cambiar ni desenlazar. Los otros campos del chofer (nombre, teléfono, estado) siguen editables por el personal.
create or replace function guard_driver_profile_link() returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.profile_id is not distinct from old.profile_id then
    return new;
  end if;
  if tg_op = 'INSERT' and new.profile_id is null then
    return new;
  end if;
  if auth.uid() is not null then
    raise exception 'driver_profile_link_forbidden' using errcode = '42501',
      hint = 'El enlace chofer-usuario solo lo crea el servidor al provisionar la cuenta.';
  end if;
  if new.profile_id is not null and not exists (
    select 1 from memberships
     where profile_id = new.profile_id
       and municipality_id = new.municipality_id
       and role = 'driver'
       and status = 'active'
  ) then
    raise exception 'driver_profile_link_invalid' using errcode = '23514',
      hint = 'El usuario enlazado debe ser chofer activo de este ayuntamiento.';
  end if;
  return new;
end $$;

drop trigger if exists drivers_profile_link_guard on drivers;
create trigger drivers_profile_link_guard before insert or update of profile_id on drivers
  for each row execute function guard_driver_profile_link();
