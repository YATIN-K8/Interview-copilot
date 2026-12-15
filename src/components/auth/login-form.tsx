"use client";

import { focusEditField } from "@/lib/focus-edit-field";
import { signIn } from "next-auth/react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import SmokyBackground from "./smoky-background";

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.98-6.19a24.04 24.04 0 0 0 0 21.56l7.98-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

function EyeIcon({ open }: { open: boolean }) {
  return open ? (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ) : (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  );
}

function LoginFormInner() {
  const searchParams = useSearchParams();
  const error = searchParams.get("error");
  const callbackUrl = searchParams.get("callbackUrl") || "/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [formError, setFormError] = useState("");
  const [emailLoading, setEmailLoading] = useState(false);
  const [showGuestPrompt, setShowGuestPrompt] = useState(false);
  const [guestName, setGuestName] = useState("");
  const [guestLoading, setGuestLoading] = useState(false);

  function markDashboardArrival() {
    try { sessionStorage.setItem("antifirm.arrival", "1"); } catch {}
  }
  const handleGuestSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const nameToUse = guestName.trim() || "Guest";
    setGuestLoading(true);
    localStorage.setItem("guestName", nameToUse);
    markDashboardArrival();
    await signIn("guest", {
      callbackUrl,
      guestName: nameToUse,
    });
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!email.trim() || !password.trim()) {
      setFormError("Please enter both email and password.");
      return;
    }
    if (typeof window !== "undefined") {
      localStorage.removeItem("guestName");
    }
    setEmailLoading(true);
    const res = await signIn("email-password", {
      email: email.trim().toLowerCase(),
      password,
      callbackUrl,
      redirect: false,
    });
    setEmailLoading(false);
    if (res?.error) {
      setFormError("Invalid email or password. Please try again.");
    } else if (res?.ok) {
      markDashboardArrival();
      window.location.href = res.url || "/dashboard";
    }
  };

  return (
    <div className="relative isolate min-h-dvh bg-black">
      <style>{`
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(18px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .fade-in-up { animation: fadeInUp 0.5s ease-out both; }
      `}</style>

      <SmokyBackground />

      <div className="relative z-10 flex min-h-dvh w-full items-center justify-center overflow-hidden p-4 font-sans text-white sm:p-6">
        <div className="relative w-full max-w-[420px] mx-auto fade-in-up">
          <div className="relative backdrop-blur-2xl bg-black/[0.90] border border-white/15 rounded-3xl p-6 sm:p-8 shadow-[0_24px_80px_rgba(0,0,0,0.95)]">
            <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-white/[0.018] via-transparent to-transparent pointer-events-none" />
            <div className="relative z-10">
              <div className="text-center mb-6">
                <h1 className="mb-2">
                  <Image unoptimized priority src="/antifirm-wordmark.svg" alt="AntiFirm." width={224} height={60} className="mx-auto h-auto w-48 sm:w-56" />
                </h1>
                <p className="text-sm text-zinc-400 leading-relaxed font-sans">
                  Sign in to access your AI &amp; Human interview workspace
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-4 px-3.5 py-2.5 rounded-xl bg-black/80 border border-white/15 text-zinc-200 text-xs text-center"
                >
                  {error === "OAuthAccountNotLinked"
                    ? "This email is already linked to another sign-in method."
                    : "Authentication failed. Please try again."}
                </div>
              )}

              <div className="flex flex-col gap-3">
                <button
                  id="btn-google-signin"
                  type="button"
                  onClick={() => {
                    if (typeof window !== "undefined") localStorage.removeItem("guestName");
                    markDashboardArrival();
                    signIn("google", { callbackUrl });
                  }}
                  className="w-full h-11 sm:h-12 bg-black/80 hover:bg-zinc-900/90 border border-white/15 hover:border-white/30 text-white rounded-xl px-4 transition-all duration-300 font-medium text-sm flex items-center justify-center gap-2.5 shadow-md shadow-black/60 hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
                >
                  <GoogleIcon />
                  Continue with Google
                </button>

                <div className="flex items-center gap-3 my-0.5">
                  <div className="h-px flex-1 bg-white/10" />
                  <span className="text-[11px] text-zinc-400 font-medium">
                    or continue with email
                  </span>
                  <div className="h-px flex-1 bg-white/10" />
                </div>

                <form onSubmit={handleEmailSignIn} className="flex flex-col gap-3">
                  {formError && (
                    <div
                      role="alert"
                      className="px-3.5 py-2 rounded-xl bg-black/80 border border-white/15 text-zinc-200 text-xs text-center"
                    >
                      {formError}
                    </div>
                  )}

                  <div className="flex flex-col gap-1.5 text-left">
                    <label
                      htmlFor="login-email"
                      className="text-xs text-zinc-300 font-medium pl-1"
                    >
                      Email
                    </label>
                    <input
                      id="login-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setFormError("");
                      }}
                      placeholder="you@example.com"
                      className="w-full h-11 sm:h-12 bg-black/80 border border-white/15 focus:border-white/40 focus:ring-1 focus:ring-white/20 rounded-xl px-3.5 text-base sm:text-sm text-white placeholder:text-zinc-400 backdrop-blur-sm outline-none transition-all"
                      required
                    />
                  </div>

                  <div className="flex flex-col gap-1.5 text-left">
                    <label
                      htmlFor="login-password"
                      className="text-xs text-zinc-300 font-medium pl-1"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="login-password"
                        name="password"
                        type={showPass ? "text" : "password"}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          setFormError("");
                        }}
                        placeholder="••••••••"
                        className="w-full h-11 sm:h-12 bg-black/80 border border-white/15 focus:border-white/40 focus:ring-1 focus:ring-white/20 rounded-xl px-3.5 pr-10 text-base sm:text-sm text-white placeholder:text-zinc-400 backdrop-blur-sm outline-none transition-all"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                        aria-label={showPass ? "Hide password" : "Show password"}
                      >
                        <EyeIcon open={showPass} />
                      </button>
                    </div>
                  </div>

                  <button
                    id="btn-email-signin"
                    type="submit"
                    disabled={emailLoading}
                    className="w-full h-11 sm:h-12 bg-royal hover:bg-royal-hover border border-royal-edge/35 text-white rounded-xl px-6 transition-all duration-300 font-medium text-sm flex items-center justify-center gap-2 hover:shadow-lg hover:shadow-blue-950/60 hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {emailLoading && (
                      <span className="inline-block w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    )}
                    {emailLoading ? "Signing in..." : "Sign in with Email"}
                  </button>
                </form>

                <div className="flex items-center gap-3 my-0.5">
                  <div className="h-px flex-1 bg-white/10" />
                  <span className="text-[11px] text-zinc-400 font-medium">or</span>
                  <div className="h-px flex-1 bg-white/10" />
                </div>

                {showGuestPrompt ? (
                  <form
                    onSubmit={handleGuestSignIn}
                    className="flex flex-col gap-2.5 p-3.5 rounded-2xl bg-black/85 border border-white/15 backdrop-blur-md shadow-xl"
                  >
                    <div className="flex flex-col gap-1 text-left">
                      <label
                        htmlFor="guest-name"
                        className="text-xs text-zinc-300 font-medium"
                      >
                        What should we call you?
                      </label>
                      <input
                        id="guest-name"
                        type="text"
                        ref={focusEditField}
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder="Enter your name or alias"
                        className="w-full h-10 bg-black/80 border border-white/15 focus:border-white/40 rounded-xl px-3 text-base sm:text-sm text-white placeholder:text-zinc-400 outline-none transition-colors"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={guestLoading}
                        className="min-h-10 flex-1 bg-black hover:bg-zinc-900 border border-white/20 text-white rounded-xl py-2 text-xs font-semibold transition-all disabled:opacity-50 cursor-pointer"
                      >
                        {guestLoading ? "Connecting..." : "Enter"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowGuestPrompt(false)}
                        className="min-h-10 px-3.5 py-2 bg-zinc-950 hover:bg-zinc-900 border border-white/10 text-zinc-400 hover:text-white rounded-xl text-xs transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    id="btn-guest-signin"
                    type="button"
                    onClick={() => setShowGuestPrompt(true)}
                    className="w-full h-11 sm:h-12 bg-black/80 hover:bg-zinc-900/90 border border-white/15 hover:border-white/30 text-white rounded-xl px-4 transition-all duration-300 font-medium text-sm flex items-center justify-center gap-2 backdrop-blur-sm hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
                  >
                    Continue as Guest
                  </button>
                )}
              </div>

              <p className="text-zinc-400 text-xs text-center mt-5">
                Don&apos;t have an account?{" "}
                <Link
                  href="/register"
                  className="text-link-night hover:text-white hover:underline underline-offset-2 font-medium"
                >
                  Sign up
                </Link>
              </p>
            </div>
            <div className="absolute inset-0 rounded-3xl bg-gradient-to-t from-transparent via-white/[0.015] to-white/[0.03] pointer-events-none" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function LoginForm() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh w-full items-center justify-center bg-black text-white">
          <div className="animate-pulse text-gray-400">Loading...</div>
        </div>
      }
    >
      <LoginFormInner />
    </Suspense>
  );
}
