import { getServerSession } from "next-auth";
import { headers } from "next/headers";
import { authOptions } from "@/lib/auth-options";
import { supabaseAdmin } from "@/lib/supabase/admin";

export interface AuthUser {
  id: string;
  email?: string;
  user_metadata: {
    full_name?: string;
    name?: string;
    avatar_url?: string;
  };
}

/**
 * Server-side helper to get the authenticated user.
 * Supports NextAuth session cookies (web) and Supabase Bearer tokens (mobile/API).
 */
export async function getAuthUser(): Promise<AuthUser | null> {
  // 1. Try NextAuth session (web)
  try {
    const session = await getServerSession(authOptions);
    const sessionUser = session?.user as
      | { id?: string; email?: string | null; name?: string | null; image?: string | null }
      | undefined;
    if (sessionUser?.id) {
      return {
        id: sessionUser.id,
        email: sessionUser.email ?? undefined,
        user_metadata: {
          full_name: sessionUser.name ?? undefined,
          name: sessionUser.name ?? undefined,
          avatar_url: sessionUser.image ?? undefined,
        },
      };
    }
  } catch (e) {
    console.error("[getAuthUser] NextAuth session error:", e);
  }

  // 2. Try Bearer token auth (mobile / external API clients)
  try {
    const reqHeaders = await headers();
    const authHeader =
      reqHeaders.get("authorization") ?? reqHeaders.get("Authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7);
      const { data, error } = await supabaseAdmin.auth.getUser(token);
      if (error) {
        console.error(
          "[getAuthUser] Bearer token validation failed:",
          error.message,
        );
      }
      if (data?.user) {
        return {
          id: data.user.id,
          email: data.user.email ?? undefined,
          user_metadata: {
            full_name: data.user.user_metadata?.full_name as string | undefined,
            name: data.user.user_metadata?.name as string | undefined,
            avatar_url: data.user.user_metadata?.avatar_url as string | undefined,
          },
        };
      }
    }
  } catch (e) {
    console.error("[getAuthUser] Bearer auth error:", e);
  }

  return null;
}
