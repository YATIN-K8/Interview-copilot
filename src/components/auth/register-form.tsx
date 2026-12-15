"use client";

import { useAppLocale } from "@/components/app-locale-provider";
import SmokyBackground from "./smoky-background";
import { AntifirmWordmark } from "@/components/ui/antifirm-logo";
import { Button } from "@/components/ui/button";
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { createClient } from "@/lib/supabase/client";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

export function RegisterForm() {
  const { toast } = useToast();
  const { t } = useAppLocale();
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const supabase = createClient();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const defaultName = email.split("@")[0].replace(/[._-]+/g, " ");
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: defaultName },
        },
      });

      if (error) {
        toast({
          title: t("auth.registrationFailed"),
          description: error.message,
          variant: "destructive",
        });
        return;
      }

      if (data.user?.identities?.length === 0) {
        toast({
          title: t("auth.accountExists"),
          description: t("auth.accountExistsDescription"),
          variant: "destructive",
        });
        return;
      }

      if (data.session || data.user) {
        const { signIn } = await import("next-auth/react");
        const signInRes = await signIn("email-password", {
          email: email.trim().toLowerCase(),
          password,
          callbackUrl: "/dashboard",
          redirect: false,
        });
        if (!signInRes?.error) {
          window.location.href = "/dashboard";
          return;
        }
      }

      toast({
        title: t("auth.registrationFailed"),
        description: "Account created, please sign in on the login page.",
        variant: "destructive",
      });
      window.location.href = "/login";
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="dark relative isolate flex min-h-dvh items-center justify-center bg-black p-4 text-white">
    <SmokyBackground />
    <Card className="relative z-10 w-full max-w-[420px] rounded-3xl border-white/15 bg-black/90 p-2 text-white shadow-2xl backdrop-blur-2xl">
      <CardHeader className="text-center">
        <AntifirmWordmark className="mx-auto mb-2 h-auto w-48" />
        <CardTitle className="font-heading text-2xl">
          <h1>{t("auth.createAccount")}</h1>
        </CardTitle>
        <CardDescription>{t("auth.createAccountSubtitle")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">{t("auth.email")}</Label>
            <Input
              id="email"
              type="email"
              placeholder={t("auth.emailPlaceholder")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">{t("auth.password")}</Label>
            <Input
              id="password"
              type="password"
              placeholder={t("auth.passwordHint")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
            />
          </div>
          <Button className="w-full" type="submit" disabled={loading}>
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t("auth.createAccount")}
          </Button>
        </form>
      </CardContent>
      <CardFooter className="justify-center">
        <p className="text-sm text-muted-foreground">
          {t("auth.haveAccount")}{" "}
          <Link href="/login" className="text-link hover:underline">
            {t("auth.signIn")}
          </Link>
        </p>
      </CardFooter>
    </Card>
    </div>
  );
}
