// SW-150 (H3): aceptación de documentos legales. El llamador se identifica con su propio JWT;
// service_role permanece solo dentro de la Edge Function. El manifiesto y los textos viajan como módulo JS generado
// (node scripts/build-legal-bundle.mjs --write), porque los archivos sueltos de docs/legal no se empaquetan al desplegar.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { createAcceptLegalHandler } from './handler.js';
import { manifest, templates } from './legal-bundle.js';

Deno.serve(createAcceptLegalHandler({ createClient, env: Deno.env, manifest, templates }));
