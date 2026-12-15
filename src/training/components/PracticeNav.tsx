"use client";
import { Link, useRouter, usePathname, isPracticeRoom } from "@/training/navigation";
import { ScrollArea } from "@base-ui/react/scroll-area";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PracticeNav({
  labels,
  children,
  coding,
}: {
  labels: string[];
  children: React.ReactNode;
  coding: boolean;
}) {
  const path = usePathname();
  const router=useRouter();
  if (isPracticeRoom(path) || path === "/training/settings") return children;
  const links = [
    "dashboard",
    "session/new",
    "questions",
    "bookmarks",
    "history",
    "analytics",
  ].map((route, i) => ({ route, label: labels[i] }));
  if (coding) links.splice(3, 0, { route: "coding", label: "Coding" });
  return (
    <div className="practice-space mx-auto w-full max-w-7xl">
      {path === "/training/dashboard" && (
        <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Practice</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {coding
                ? "Prepare for interviews, solve coding challenges and review your progress."
                : "Prepare for interviews and review your progress."}
            </p>
          </div>
          <Button asChild>
            <Link href="/training/session/new">
              <Plus className="mr-2 size-4" />
              New session
            </Link>
          </Button>
        </header>
      )}
      <nav
        aria-label="Practice"
        className="flex flex-wrap items-center justify-between gap-3 border-b pb-3"
      >
        <select aria-label="Practice section" className="h-10 min-w-0 flex-1 rounded-lg border bg-card px-3 text-sm font-medium md:hidden" value={path.endsWith("/results")?"/training/history":path} onChange={e=>router.push(e.target.value)}>
          {links.map(({route,label})=><option key={route} value={"/training/"+route}>{label}</option>)}
        </select>
        <ScrollArea.Root className="relative hidden min-w-0 w-full md:block xl:w-auto xl:flex-1">
          <ScrollArea.Viewport className="rounded-xl focus-visible:ring-2 focus-visible:ring-ring">
            <ScrollArea.Content className="flex w-max gap-1 rounded-xl border bg-card p-1">
              {links.map(({ route, label }) => {
                const href = "/training/" + route;
                const active =
                  path === href ||
                  (route === "history" && path.endsWith("/results"));
                return (
                  <Button
                    key={href}
                    asChild
                    size="sm"
                    variant="ghost"
                    className={
                      active
                        ? "shrink-0 px-3 text-xs sm:px-3 sm:text-sm bg-primary text-primary-foreground hover:bg-royal-hover hover:text-white"
                        : "shrink-0 px-3 text-xs text-muted-foreground sm:px-3 sm:text-sm"
                    }
                  >
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                    >
                      {label}
                    </Link>
                  </Button>
                );
              })}
            </ScrollArea.Content>
          </ScrollArea.Viewport>
          <ScrollArea.Scrollbar
            orientation="horizontal"
            className="absolute inset-x-0 -bottom-1 h-1 opacity-0 data-[scrolling]:opacity-100"
          >
            <ScrollArea.Thumb className="rounded-full bg-muted-foreground" />
          </ScrollArea.Scrollbar>
        </ScrollArea.Root>
        {path !== "/training/dashboard" && !path.endsWith("/session/new") && (
          <Button asChild size="sm" className="shrink-0">
            <Link href="/training/session/new">
              <Plus className="mr-2 size-4" />
              {labels[6]}
            </Link>
          </Button>
        )}
      </nav>
      {children}
    </div>
  );
}
