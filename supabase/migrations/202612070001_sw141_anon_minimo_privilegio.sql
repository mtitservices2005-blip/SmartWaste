-- SW-141 (auditoría de seguridad M1): mínimo privilegio para el rol anónimo.
-- 202607150006_sw020_rls_fixes.sql dio SELECT/INSERT/UPDATE/DELETE a `anon` sobre TODAS las tablas de public y lo dejó
-- como privilegio por defecto de las tablas futuras. Hoy solo RLS frena a un visitante anónimo: una política mal
-- escrita (o una tabla nueva sin RLS) lo expondría. Los únicos accesos directos legítimos de anon son del formulario
-- ciudadano: INSERT en citizen_reports (política anon_insert_citizen_report, sin SELECT: ver shared/citizen-portal.js) y
-- SELECT en sectors (SW-060: política anon_read_sectors, acotada a sectores activos de ayuntamientos en alta; además la
-- política de INSERT de citizen_reports consulta sectors con los privilegios de anon para validar sector_id).
-- Lo demás público va por funciones (public_live_fleet, public_route_schedule, municipality_is_onboarded), que tienen
-- su propio EXECUTE y no dependen de estos privilegios. authenticated y service_role no cambian.
revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
grant insert on public.citizen_reports to anon;
grant select on public.sectors to anon;
