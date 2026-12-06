import { isIP } from "node:net";
import { reserveUsage } from "@/lib/usage-admission";
import type { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase/admin";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Resolves or provisions a Supabase auth.users / profiles UUID for a NextAuth user
 * so all existing Postgres foreign keys, tRPC routers, and workspace queries work seamlessly.
 */
async function resolveOrCreateDbUserId(params: {
  candidateId?: string;
  email?: string | null;
  name?: string | null;
  image?: string | null;
}): Promise<string | undefined> {
  if (params.candidateId && UUID_RE.test(params.candidateId)) {
    return params.candidateId;
  }

  const email = params.email?.trim().toLowerCase();
  if (!email) return params.candidateId;

  try {
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("email", email)
      .maybeSingle();

    if (profile?.id) {
      return profile.id;
    }

    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: {
        full_name: params.name ?? email.split("@")[0],
        avatar_url: params.image ?? undefined,
      },
    });

    if (!error && created?.user?.id) {
      return created.user.id;
    }

    // Fallback if user already exists in auth.users without a profile row yet
    const { data: listData } = await supabaseAdmin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    const matched = listData?.users?.find(
      (u) => u.email?.toLowerCase() === email,
    );
    if (matched?.id) {
      await supabaseAdmin.from("profiles").upsert(
        {
          id: matched.id,
          email,
          name: params.name ?? email.split("@")[0],
          image: params.image ?? null,
        },
        { onConflict: "id" },
      );
      return matched.id;
    }
  } catch (err) {
    console.error("[NextAuth] Failed to resolve DB user UUID:", err);
  }

  return params.candidateId;
}

export const authOptions: NextAuthOptions = {
  providers: [
    ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? [
          GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          }),
        ]
      : []),

    CredentialsProvider({
      id: "email-password",
      name: "Email & Password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = (credentials?.email as string | undefined)
          ?.trim()
          .toLowerCase();
        const password = credentials?.password as string | undefined;

        if (!email || !password || await reserveUsage(email, "login")) return null;

        const adminEmail = (process.env.ADMIN_EMAIL || "").toLowerCase();
        const adminPassword = process.env.ADMIN_PASSWORD || "";
        if (process.env.NODE_ENV !== "production" && adminEmail && adminPassword) {
          if (email === adminEmail && password === adminPassword) {
            return { id: email, name: email.split("@")[0], email };
          }
        }

        // Authenticate against Supabase Auth users
        const supabaseUrl = process.env.SUPABASE_URL;
        const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
        if (supabaseUrl && supabaseAnonKey) {
          const client = createSupabaseClient(supabaseUrl, supabaseAnonKey, {
            auth: { persistSession: false, autoRefreshToken: false },
          });
          const { data, error } = await client.auth.signInWithPassword({
            email,
            password,
          });
          if (!error && data.user) {
            return {
              id: data.user.id,
              name:
                (data.user.user_metadata?.full_name as string | undefined) ||
                email.split("@")[0],
              email: data.user.email || email,
              image:
                (data.user.user_metadata?.avatar_url as string | undefined) ||
                null,
            };
          }
        }

        return null;
      },
    }),

    CredentialsProvider({
      id: "guest",
      name: "Guest Account",
      credentials: {
        guestName: { label: "Guest Name", type: "text" },
      },
      async authorize(credentials, request) {
        // Vercel supplies this header independently of caller-provided forwarding headers.
        const forwarded = process.env.VERCEL === "1" ? request.headers?.["x-vercel-forwarded-for"] : undefined;
        const address = typeof forwarded === "string" ? forwarded.split(",")[0].trim() : "";
        if (isIP(address) && await reserveUsage(address, "guestLoginClient")) return null;
        if (await reserveUsage("guest-signins", "guestLogin")) return null;
        const guestEmail = `guest_${crypto.randomUUID()}@antifirm.local`;
        const guestName =
          (credentials?.guestName as string | undefined)?.trim() || "Guest";
        return {
          id: guestEmail,
          name: guestName,
          email: guestEmail,
        };
      },
    }),
  ],
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const dbUserId = await resolveOrCreateDbUserId({
          candidateId: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
        });
        token.id = dbUserId ?? user.id;
        token.name = user.name;
        token.email = user.email;
        token.picture = user.image;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as Record<string, unknown>).id = token.id;
        session.user.name = (token.name as string) || session.user.name;
        session.user.email = (token.email as string) || session.user.email;
        if (token.picture) {
          session.user.image = token.picture as string;
        }
      }
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};
