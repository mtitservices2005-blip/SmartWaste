// SW-122: solicitud pública de acceso de un ayuntamiento. Sin sesión (verify_jwt desactivado en el despliegue);
// service_role queda solo en esta función y nunca llega al navegador.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { createRequestSignupHandler } from './handler.js';

Deno.serve(createRequestSignupHandler({ createClient, env: Deno.env }));
