// Path: src/lib/supabase.ts   Change type: NEW
import { createClient, SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** False until the two environment variables are set (see .env.example). */
export const isConfigured = Boolean(url && key);

export const supabase: SupabaseClient = createClient(
  url ?? "https://not-configured.supabase.co",
  key ?? "not-configured",
);
