-- SW-143 (auditoría de seguridad B2): fijar search_path en 17 funciones de public que no lo tenían (linter de Supabase
-- function_search_path_mutable): guardias de tenant, utilidades de flota y triggers de updated_at/estado. Es ALTER FUNCTION:
-- no redefine cuerpos ni cambia permisos. Todas son SECURITY INVOKER y solo tocan tablas de public.
-- NO se revoca EXECUTE a anon en has_municipality_role / has_platform_role / current_driver_id: las políticas RLS de rol
-- `public` (tenant_read, tenant_insert_staff) las evalúan con los privilegios del llamante, también para anon en
-- sectors y citizen_reports; revocarlo rompería el formulario ciudadano con "permission denied for function".
alter function public.assert_same_municipality(text, uuid, uuid) set search_path = public;
alter function public.current_profile_id() set search_path = public;
alter function public.derive_vehicle_status(boolean, timestamp with time zone, numeric, timestamp with time zone, timestamp with time zone) set search_path = public;
alter function public.fleet_caller_sees_all() set search_path = public;
alter function public.fleet_try_numeric(text) set search_path = public;
alter function public.fleet_try_timestamptz(text) set search_path = public;
alter function public.fleet_try_uuid(text) set search_path = public;
alter function public.guard_fleet_alert_tenant() set search_path = public;
alter function public.guard_fuel_log_tenant() set search_path = public;
alter function public.guard_incident_tenant() set search_path = public;
alter function public.guard_route_run_tenant() set search_path = public;
alter function public.guard_route_stop_tenant() set search_path = public;
alter function public.guard_vehicle_assignment_tenant() set search_path = public;
alter function public.guard_vehicle_live_state_tenant() set search_path = public;
alter function public.guard_vehicle_position_tenant() set search_path = public;
alter function public.set_updated_at_and_version() set search_path = public;
alter function public.set_vehicle_live_state_status() set search_path = public;
