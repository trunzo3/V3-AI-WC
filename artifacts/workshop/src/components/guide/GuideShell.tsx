import { useEffect, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { Menu, X } from "lucide-react";
import type { CohortSettings } from "@workspace/api-client-react";
import { CohortLogos } from "@/components/workshop/CohortLogos";
import { cardPath, CONTENTS_PATH, REFERENCE_PATH } from "@/lib/guide-routes";

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

export function GuideShell({
  settings,
  resume,
  onResume,
  children,
}: {
  settings?: CohortSettings;
  /** Where Resume leads. Left out until he has started. */
  resume?: string | null;
  onResume?: () => void;
  children: ReactNode;
}) {
  const nav: Array<{ label: string; href: string; onClick?: () => void }> = [
    { label: "Contents", href: CONTENTS_PATH },
    { label: "My meeting card", href: cardPath() },
    ...(resume ? [{ label: "Resume where I left off", href: resume, onClick: onResume }] : []),
    { label: "Reference", href: REFERENCE_PATH },
  ];
  const [menuOpen, setMenuOpen] = useState(false);
  // The app's page setting stops zooming on phones. The guide's screenshots
  // and text need it.
  useEffect(() => {
    const viewport = document.querySelector('meta[name="viewport"]');
    const original = viewport?.getAttribute("content");
    if (!viewport || !original) return undefined;
    viewport.setAttribute("content", "width=device-width, initial-scale=1.0");
    return () => viewport.setAttribute("content", original);
  }, []);
  return (
    <div className="min-h-[100dvh] bg-background">
      <header
        className="sticky top-0 z-40 border-b bg-background"
        onKeyDown={(e) => e.key === "Escape" && setMenuOpen(false)}
      >
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4">
          <Link href="/home" className={`min-w-0 max-w-lg flex-1 rounded-md ${focusRing}`} data-testid="guide-home-link">
            <CohortLogos settings={settings} />
            <span className="sr-only">Home</span>
          </Link>
          <nav className="hidden shrink-0 gap-1 lg:flex" aria-label="Guide">
            {nav.map((item) => (
              <Link key={item.label} href={item.href} onClick={item.onClick} className={`flex min-h-[44px] items-center rounded-md px-3 font-medium text-primary hover:bg-secondary ${focusRing}`}>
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
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-md border text-primary lg:hidden ${focusRing}`}
            data-testid="guide-menu-button"
          >
            {menuOpen ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
          </button>
        </div>
        {menuOpen && (
          <nav id="guide-menu" className="border-t px-4 py-2 lg:hidden" aria-label="Guide">
            {nav.map((item) => (
              <Link key={item.label} href={item.href} onClick={() => { setMenuOpen(false); item.onClick?.(); }} className={`flex min-h-[48px] items-center rounded-md px-2 text-lg font-medium text-primary hover:bg-secondary ${focusRing}`}>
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
