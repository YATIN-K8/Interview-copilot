"use client";

import Link from "next/link";
import { AntifirmWordmark } from "@/components/ui/antifirm-logo";
import { DocsSearch } from "./docs-search";
import { ExternalLink } from "lucide-react";

export function DocsHeader() {
  return (
    <header className="sticky top-0 z-50 bg-card/80 backdrop-blur-md border-b border-border/40">
      <div className="flex items-center gap-6 px-6 py-3">
        <Link
          href="/docs"
          className="flex items-center gap-1.5 shrink-0 group"
        >
          <AntifirmWordmark className="shrink-0" />
        </Link>

        <div className="flex-1 max-w-lg mx-auto">
          <DocsSearch compact />
        </div>

        <nav className="hidden md:flex items-center gap-5 shrink-0">
          <Link
            href="/"
            target="_blank"
            className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            Home
            <ExternalLink className="h-3 w-3" />
          </Link>
          <Link
            href="/register"
            className="bg-primary text-white text-xs font-semibold px-4 py-2 rounded-lg hover:bg-primary/90 transition-all duration-200"
          >
            Get Started
          </Link>
        </nav>
      </div>
    </header>
  );
}
