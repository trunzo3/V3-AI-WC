import { useState, type ReactNode } from "react";
import { Link } from "wouter";
import { Menu, X } from "lucide-react";
import type { CohortSettings } from "@workspace/api-client-react";
import { CohortLogos } from "@/components/workshop/CohortLogos";
import { CONTENTS_PATH, REFERENCE_PATH } from "@/lib/guide";

const NAV = [
  { label: "Contents", href: CONTENTS_PATH },
  { label: "Reference", href: REFERENCE_PATH },
];
const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

export function GuideShell({ settings, children }: { settings?: CohortSettings; children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="min-h-[100dvh] bg-background">
      <header
        className="sticky top-0 z-40 border-b bg-background"
        onKeyDown={(e) => e.key === "Escape" && setMenuOpen(false)}
      >
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4">
          <Link href="/home" aria-label="Home" className={`min-w-0 max-w-lg flex-1 rounded-md ${focusRing}`} data-testid="guide-home-link">
            <CohortLogos settings={settings} />
          </Link>
          <nav className="hidden gap-2 md:flex" aria-label="Guide">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} className={`flex min-h-[44px] items-center rounded-md px-4 font-medium text-primary hover:bg-secondary ${focusRing}`}>
                {item.label}
              </Link>
            ))}
          </nav>
          <button
            type="button"
            aria-label="Menu"
            aria-expanded={menuOpen}
            aria-controls="guide-menu"
            onClick={() => setMenuOpen((v) => !v)}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-md border text-primary md:hidden ${focusRing}`}
            data-testid="guide-menu-button"
          >
            {menuOpen ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
          </button>
        </div>
        {menuOpen && (
          <nav id="guide-menu" className="border-t px-4 py-2 md:hidden" aria-label="Guide">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} onClick={() => setMenuOpen(false)} className={`flex min-h-[48px] items-center rounded-md px-2 text-lg font-medium text-primary hover:bg-secondary ${focusRing}`}>
                {item.label}
              </Link>
            ))}
          </nav>
        )}
      </header>
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">{children}</main>
    </div>
  );
}
