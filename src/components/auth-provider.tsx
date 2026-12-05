"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useSession } from "next-auth/react";
import type { Tables } from "@/lib/supabase/types";

export interface ClientAuthUser {
  id: string;
  email?: string;
  user_metadata: {
    full_name?: string;
    name?: string;
    avatar_url?: string;
  };
}

type AuthContextType = {
  user: ClientAuthUser | null;
  profile: Tables<"profiles"> | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  loading: true,
  refreshProfile: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const [profile, setProfile] = useState<Tables<"profiles"> | null>(null);

  const user = useMemo<ClientAuthUser | null>(() => {
    const sUser = session?.user as
      | { id?: string; email?: string | null; name?: string | null; image?: string | null }
      | undefined;
    if (!sUser?.id) return null;
    return {
      id: sUser.id,
      email: sUser.email ?? undefined,
      user_metadata: {
        full_name: sUser.name ?? undefined,
        name: sUser.name ?? undefined,
        avatar_url: sUser.image ?? undefined,
      },
    };
  }, [session]);

  const fetchProfile = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/profile", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setProfile((json.profile as Tables<"profiles"> | null) ?? null);
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    if (status === "authenticated" && user?.id) {
      void fetchProfile();
    } else if (status === "unauthenticated") {
      setProfile(null);
    }
  }, [status, user?.id, fetchProfile]);

  const loading = status === "loading";

  const value = useMemo(
    () => ({ user, profile, loading, refreshProfile: fetchProfile }),
    [user, profile, loading, fetchProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
