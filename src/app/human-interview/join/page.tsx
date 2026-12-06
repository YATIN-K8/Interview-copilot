"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, ArrowRight, Users, ShieldCheck, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function HumanInterviewJoinIndexPage() {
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
    router.push(`/human-interview/join/${encodeURIComponent(cleanId)}`);
  };

  return (
    <div className="relative min-h-screen bg-background text-foreground flex flex-col justify-between items-center px-4 py-8 overflow-hidden">
      {/* Background radial glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[350px] bg-gradient-to-tr from-[#6f93ef]/20 to-[#9ab4f7]/10 blur-[120px] rounded-full pointer-events-none" />

      {/* Header */}
      <header className="w-full max-w-4xl flex items-center justify-between pb-6 border-b border-border z-10">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#9ab4f7] to-[#6f93ef] flex items-center justify-center shadow-lg shadow-[#6f93ef]/20">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-base font-semibold tracking-tight">Antifirm</h1>
            <p className="text-xs text-muted-foreground">Human-Led Live Assessment</p>
          </div>
        </div>
        <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs font-medium">
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span>Room Ready</span>
        </div>
      </header>

      {/* Main Card */}
      <main className="w-full max-w-md my-auto z-10">
        <Card className="bg-card backdrop-blur-xl border-border shadow-2xl">
          <CardHeader className="text-center pb-4">
            <div className="w-12 h-12 rounded-2xl bg-muted border border-border flex items-center justify-center mx-auto mb-3 text-[#9ab4f7]">
              <Users className="w-6 h-6" />
            </div>
            <CardTitle className="text-xl font-bold">Join Human Interview</CardTitle>
            <CardDescription className="text-sm text-muted-foreground">
              Enter your assigned Candidate ID or invitation code to connect with your interviewer.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleJoin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="candidateId" className="text-xs font-medium text-muted-foreground">
                  Candidate ID / Room Code
                </Label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="candidateId"
                    type="text"
                    placeholder="e.g. cand_982b4a or demo"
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
                className="w-full bg-gradient-to-r from-[#7b9ef5] to-[#6f93ef] hover:from-[#6e90e6] hover:to-[#6186e2] text-white font-medium py-2 rounded-lg transition-all shadow-md shadow-[#6f93ef]/25 flex items-center justify-center gap-2"
              >
                <span>Enter Room</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </form>

            <div className="mt-6 pt-5 border-t border-border flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Real-Time AI Copilot Assisted Room</span>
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
