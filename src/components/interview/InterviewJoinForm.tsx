"use client";

import { AntifirmWordmark } from "@/components/ui/antifirm-logo";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Video, Users, ShieldCheck, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function InterviewJoinForm({ human = false }: { human?: boolean }) {
  const Icon = human ? Users : Video;
  const route = human ? "/human-interview/join" : "/interview/join";
  const router = useRouter();
  const [candidateId, setCandidateId] = useState("");
  const [error, setError] = useState("");

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = candidateId.trim();
    if (!cleanId) {
      setError("Please enter your Candidate ID or Interview Code.");
      return;
    }
    setError("");
    router.push(`${route}/${encodeURIComponent(cleanId)}`);
  };

  return (
    <div className="dark relative min-h-dvh bg-background text-foreground flex flex-col justify-between items-center px-4 py-8 overflow-hidden">
      {/* Background radial glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[350px] bg-primary/25 blur-[120px] rounded-full pointer-events-none" />

      {/* Header */}
      <header className="w-full max-w-4xl flex flex-wrap items-center justify-between gap-3 pb-6 border-b border-border z-10">
        <div className="flex items-center gap-3">
          <div>
            <h1><AntifirmWordmark /></h1>
            <p className="text-xs text-muted-foreground">{human ? "Human-Led Live Assessment" : "Technical Assessment Room"}</p>
          </div>
        </div>
        <span className="rounded-full border bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">{candidateId.trim() ? "Code entered" : "Awaiting code"}</span>
      </header>

      {/* Main Card */}
      <main className="w-full max-w-md my-auto z-10">
        <Card className="bg-card backdrop-blur-xl border-border shadow-2xl">
          <CardHeader className="text-center pb-4">
            <div className="w-12 h-12 rounded-2xl bg-muted border border-border flex items-center justify-center mx-auto mb-3 text-link">
              <Icon className="w-6 h-6" />
            </div>
            <CardTitle className="text-xl font-bold">{human ? "Join Human Interview" : "Join Your Interview"}</CardTitle>
            <CardDescription className="text-sm text-muted-foreground">
              {human ? "Enter your assigned Candidate ID or invitation code to connect with your interviewer." : "Enter the unique Candidate ID or invitation code provided in your interview email."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleJoin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="candidateId" className="text-xs font-medium text-muted-foreground">
                  Invitation code or candidate ID
                </Label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="candidateId"
                    type="text"
                    placeholder="Enter your invitation code"
                    value={candidateId}
                    onChange={(e) => {
                      setCandidateId(e.target.value);
                      if (error) setError("");
                    }}
                    className="pl-9 bg-background"
                    autoFocus
                  />
                </div>
                {error && <p className="text-xs text-destructive mt-1">{error}</p>}
              </div>

              <Button
                type="submit"
                className="w-full font-medium rounded-xl h-12"
              >
                <span>{human ? "Enter Room" : "Continue to Session"}</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </form>

            <div className="mt-6 pt-5 border-t border-border flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="w-4 h-4 text-muted-foreground" />
              <span>{human ? "Real-Time AI Copilot Assisted Room" : "Encrypted WebRTC Audio & Video"}</span>
            </div>
          </CardContent>
        </Card>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-4xl text-center text-xs text-muted-foreground pt-6 border-t border-border z-10">
        &copy; {new Date().getFullYear()} Antifirm. All rights reserved.
      </footer>
    </div>
  );
}
