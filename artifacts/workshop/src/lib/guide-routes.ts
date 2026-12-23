import type { GuideEntry, GuideSetting } from "./guide";

// Every page has its own address:
//   /workshop?view=contents[&at=<module>]     Contents, at that module's group
//   /workshop?view=reference
//   /workshop?view=card[&from=<page>]
//   /workshop?step=<step>[&from=<page>]       a step kept out of its module
//   /workshop?route=<route>&module=<module>   a page of a main route
//   /workshop?module=<module>[&from=<page>]   a whole module, outside a route
// `from` is where Back leads. `via` is the module that was opened from there,
// when Next has since moved past it. `at` is a step to scroll to.

export const HOME_PATH = "/home";
export const CONTENTS_PATH = "/workshop?view=contents";
export const REFERENCE_PATH = "/workshop?view=reference";

/** Set `at` on, or remove it from, any page address. */
export function withAt(path: string, at: string | null | undefined): string {
  const [pathname, search] = path.split("?");
  const params = new URLSearchParams(search);
  if (at) params.set("at", at);
  else params.delete("at");
  const text = params.toString();
  return text ? `${pathname}?${text}` : pathname!;
}

function workshopPath(values: Record<string, string | null | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, value);
  return `/workshop?${params}`;
}

export const routePath = (route: string, module: string, at?: string) => workshopPath({ route, module, at });
export const modulePath = (module: string, from?: string | null, at?: string, via?: string) =>
  workshopPath({ module, from, via, at });
export const cardPath = (from?: string) => workshopPath({ view: "card", from });
export const stepPath = (step: string, from?: string) => workshopPath({ step, from });

/** Only pages of this app are followed. */
export function safeFrom(from: string | null): string | null {
  return from && /^\/(home|workshop)(\?|$)/.test(from) ? from : null;
}

export interface RoutePage {
  module: string;
  /** The only steps to show. Null shows the whole module. */
  steps: string[] | null;
}

/** A route lists modules, or steps that are grouped into one page per module. */
export function routePages(guide: GuideSetting, entries: GuideEntry[], route: string): RoutePage[] {
  const pages: RoutePage[] = [];
  for (const id of guide.routes[route] ?? []) {
    if (entries.some((e) => e.block.module.id === id)) {
      pages.push({ module: id, steps: null });
      continue;
    }
    const module = entries.find((e) => e.block.module.steps.some((s) => s.id === id))?.block.module.id;
    if (!module) continue;
    const last = pages.at(-1);
    if (last?.steps && last.module === module) last.steps.push(id);
    else pages.push({ module, steps: [id] });
  }
  return pages;
}

/** Back and Next inside a route. A route that ends on chosen steps has no last Next. */
export function routeNeighbors(pages: RoutePage[], route: string, module: string): { back: string; next: string | null } {
  const index = pages.findIndex((p) => p.module === module);
  const back = pages[index - 1];
  const next = pages[index + 1];
  return {
    back: back ? routePath(route, back.module) : HOME_PATH,
    next: next ? routePath(route, next.module) : pages[index]?.steps ? null : CONTENTS_PATH,
  };
}

/** Back and Next for a module opened by itself, in the full or optional order. */
export function moduleNeighbors(
  guide: GuideSetting,
  module: string,
  from: string | null,
  via: string | null,
): { back: string; next: string } {
  const full = guide.routes.full ?? [];
  const order = full.includes(module) ? full : (guide.routes.optional ?? []);
  const index = order.indexOf(module);
  const back = order[index - 1];
  const next = index < 0 ? undefined : order[index + 1];
  const opened = via && order.indexOf(via) >= 0 && order.indexOf(via) < index ? via : module;
  const start = from ?? (order === full ? HOME_PATH : CONTENTS_PATH);
  const link = (id: string) => modulePath(id, from, undefined, id === opened ? undefined : opened);
  return {
    // Without `from` there is no page to return to, so Back follows the order.
    back: back && (!from || opened !== module) ? (from ? link(back) : modulePath(back)) : start,
    next: next ? (from ? link(next) : modulePath(next)) : CONTENTS_PATH,
  };
}

/** Where a home button leads. */
export function startPath(guide: GuideSetting, entries: GuideEntry[], route: string): string {
  const first = guide.routes[route]?.[0];
  if (route === "optional") return withAt(CONTENTS_PATH, first);
  if (route === "transfer" && first) return modulePath(first, HOME_PATH);
  const page = routePages(guide, entries, route)[0];
  // Before the sections arrive, a route without a module means its first page.
  return page ? routePath(route, page.module) : workshopPath({ route });
}

/** Saved with the answers, so Resume works on another device. */
export interface GuideProgress {
  /** The main route and the module he has reached in it. */
  route?: string;
  place?: string;
  last?:
    | { kind: "route" | "module"; module: string; step?: string }
    | { kind: "step"; step: string }
    | { kind: "card" };
}

export function parseProgress(text: string): GuideProgress {
  try {
    const value: unknown = JSON.parse(text || "{}");
    return value && typeof value === "object" ? (value as GuideProgress) : {};
  } catch {
    return {};
  }
}

/** Null until something has been opened. */
export function resumePath({ route, place, last }: GuideProgress): string | null {
  const main = route && place ? routePath(route, place) : null;
  const base = main ?? HOME_PATH;
  switch (last?.kind) {
    case "route":
      return route ? routePath(route, last.module, last.step) : main;
    case "module":
      return modulePath(last.module, base, last.step);
    case "step":
      return stepPath(last.step, cardPath(base));
    case "card":
      return cardPath(base);
    default:
      return main;
  }
}
