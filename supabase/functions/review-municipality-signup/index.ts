// SW-122: aprobar o rechazar solicitudes de acceso (solo mt_superadmin). El llamador se identifica con su propio JWT;
// service_role queda solo en esta función.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { createReviewSignupHandler } from './handler.js';

Deno.serve(createReviewSignupHandler({ createClient, env: Deno.env }));
