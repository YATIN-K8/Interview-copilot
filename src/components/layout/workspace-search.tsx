"use client";

import { useEffect, useState } from "react";
import { useTourSafe } from "@/components/tour/tour-provider";
import { usePathname, useRouter } from "next/navigation";
import { ArrowUpRight, Search } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";

const sections = {
  Workspace: [
    ["Dashboard", "/dashboard"],
    ["Interviews", "/interviews"],
    ["Create interview", "/interviews/new"],
    ["Hiring projects", "/human-interview/projects"],
  ],
  Practice: [
    ["Practice overview", "/training/dashboard"],
    ["Question bank", "/training/questions"],
    ["New practice session", "/training/session/new"],
    ["Bookmarks", "/training/bookmarks"],
    ["Session history", "/training/history"],
    ["Analytics", "/training/analytics"],
    ["Practice preferences", "/training/settings"],
  ],
  Account: [
    ["Account settings", "/account"],
    ["AI models", "/settings/ai"],
    ["Usage", "/usage"],
  ],
} as const;

export function WorkspaceSearch() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const path = usePathname();

  const tourActive = useTourSafe()?.active;
  const inRoom = path.includes("/human-interview/interview/");
  useEffect(() => {
    if (inRoom || tourActive) return;
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k") return;
      if (event.target instanceof Element && event.target.closest("input,textarea,[contenteditable=true]")) return;
      if (document.querySelector('[role="dialog"][data-state="open"]')) return;
      event.preventDefault();
      setOpen(true);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [inRoom, tourActive]);

  if (inRoom) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger disabled={tourActive} aria-label="Find a page" aria-keyshortcuts="Control+k Meta+k" className="ml-auto flex h-9 shrink-0 items-center gap-3 rounded-lg px-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground lg:border lg:bg-card">
        <Search className="size-4" />
        <span className="hidden lg:inline">Find a page</span>
        <kbd className="hidden rounded border px-1.5 text-xs lg:inline">Ctrl K</kbd>
      </DialogTrigger>
      <DialogContent className="w-[calc(100%-2rem)] overflow-hidden rounded-2xl p-0" aria-describedby={undefined}>
        <DialogTitle className="sr-only">Find a page</DialogTitle>
        <Command loop label="Workspace pages">
          <CommandInput placeholder="Search pages…" className="h-14 pr-10" />
          <CommandList className="max-h-[min(60dvh,420px)] p-2">
            <CommandEmpty>No matching pages</CommandEmpty>
            {Object.entries(sections).map(([group, items]) => (
              <CommandGroup key={group} heading={group}>
                {items.map(([name, href]) => (
                  <CommandItem key={href} value={name} keywords={[group]} className="cursor-pointer rounded-lg px-3 py-2.5" onSelect={() => {
                    setOpen(false);
                    if (path !== href) router.push(href);
                  }}>
                    {name}
                    {path === href ? <span className="ml-auto text-xs text-muted-foreground">Current page</span> : <ArrowUpRight className="ml-auto size-4 text-muted-foreground" />}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

