import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cachedAdminClient: SupabaseClient | null = null;

/**
 * Mengembalikan nama bucket Supabase Storage untuk foto kendaraan.
 */
export function getSupabaseStorageBucket(): string {
  return process.env.SUPABASE_STORAGE_BUCKET?.trim() || "vehicle-photos";
}

/**
 * Mengembalikan URL proyek Supabase dari environment variable.
 */
export function getSupabaseUrl(): string {
  return process.env.SUPABASE_URL?.trim() || "";
}

/**
 * Mengembalikan instance Supabase Admin Client (menggunakan service_role key)
 * secara lazy agar aman diimpor pada unit test tanpa environment variable.
 */
export function getSupabaseAdminClient(): SupabaseClient {
  if (cachedAdminClient) {
    return cachedAdminClient;
  }

  const supabaseUrl = getSupabaseUrl();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib dikonfigurasi di environment backend."
    );
  }

  cachedAdminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return cachedAdminClient;
}
