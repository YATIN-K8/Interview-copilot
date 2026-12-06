import { Loader2 } from "lucide-react";
import { AntifirmLogo } from "@/components/ui/antifirm-logo";

export function PreparingScreen({
  title = "Preparing your interview...",
  description = "This will only take a moment.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <header className="sticky top-0 z-50 flex h-14 items-center border-b bg-card px-6">
        <div className="flex items-center gap-1">
          <AntifirmLogo size={28} className="shrink-0" />
          <span className="font-heading text-base font-bold tracking-[2px]">ANTIFIRM</span>
        </div>
      </header>
      <div className="flex flex-1 flex-col items-center justify-center gap-4">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <h1 className="text-lg font-medium">{title}</h1>
        <p className="text-sm text-muted-foreground">
          {description}
        </p>
      </div>
    </div>
  );
}
