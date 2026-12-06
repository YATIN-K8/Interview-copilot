"use client";

import Link from "next/link";
import { AntifirmLogo } from "@/components/ui/antifirm-logo";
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
          <AntifirmLogo
            size={30}
            className="transition-transform duration-300 group-hover:scale-110"
          />
          <span className="font-heading text-base font-bold tracking-[1.5px] text-foreground">
            ANTIFIRM
          </span>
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
            className="bg-mk-dark text-foreground-light text-xs font-semibold px-4 py-2 rounded-lg hover:bg-mk-dark/80 transition-all duration-200"
          >
            Get Started
          </Link>
        </nav>
      </div>
    </header>
  );
}
