-- SW-142 (auditoría de seguridad M2): audit_events solo de inserción.
-- 202607150004_sw014_auth_rls_policies.sql creó tenant_update_staff en audit_events (como en el resto de tablas del ciclo
-- genérico) y 202607150006_sw020_rls_fixes.sql dio UPDATE/DELETE/TRUNCATE a authenticated: un admin, supervisor o despachador
-- podía reescribir o borrar eventos ya registrados. Una bitácora de auditoría no se edita. El personal conserva INSERT
-- (tenant_insert_staff) y SELECT (tenant_read); service_role y el dueño de la base no cambian.
drop policy if exists tenant_update_staff on public.audit_events;
revoke update, delete, truncate on public.audit_events from authenticated;
