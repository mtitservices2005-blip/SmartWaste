// SW-122: canje de la invitación personal de un ayuntamiento aprobado. Sin sesión (verify_jwt desactivado en el despliegue);
// la autenticación es el token de un solo uso. service_role queda solo en esta función.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { createRedeemInviteHandler } from './handler.js';

Deno.serve(createRedeemInviteHandler({ createClient, env: Deno.env }));
