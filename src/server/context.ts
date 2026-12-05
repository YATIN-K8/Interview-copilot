import { supabaseAdmin } from "@/lib/supabase/admin";
import { getAuthUser } from "@/lib/auth";

export async function createContext() {
  const user = await getAuthUser();

  return {
    user,
    supabase: supabaseAdmin,
  };
}

export type Context = Awaited<ReturnType<typeof createContext>>;
