import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = {
  title: "Sign In",
  description:
    "Sign in to Antifirm with Google, Email, or Guest access.",
};

export default function LoginPage() {
  return <LoginForm />;
}
