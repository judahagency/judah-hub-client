import { useEffect, useRef } from "react";
import { contactClickEvent, loadTag, pickTag, track, trackPageView } from "./tags.js";

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      remove: (id: string) => void;
    };
  }
}

const TURNSTILE_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let turnstileScript: Promise<void> | null = null;

/** Loads Cloudflare's script once for the whole site. */
function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  turnstileScript ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = TURNSTILE_URL;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      turnstileScript = null;
      reject(new Error("turnstile_script"));
    };
    document.head.appendChild(s);
  });
  return turnstileScript;
}

export interface TurnstileProps {
  /** From the Hub settings (turnstile_site_key). */
  siteKey: string;
  lang: "es" | "en";
  /** Called with a fresh token, or null when it expires or fails. */
  onToken: (token: string | null) => void;
  className?: string;
}

/** Cloudflare Turnstile captcha. Change its `key` after each send to get a new token (each one works once). */
export function Turnstile({ siteKey, lang, onToken, className }: TurnstileProps) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onToken);
  useEffect(() => {
    cb.current = onToken;
  });

  useEffect(() => {
    let id: string | null = null;
    let cancelled = false;
    loadTurnstile()
      .then(() => {
        if (cancelled || !ref.current || !window.turnstile) return;
        id = window.turnstile.render(ref.current, {
          sitekey: siteKey,
          language: lang,
          callback: (t: string) => cb.current(t),
          "expired-callback": () => cb.current(null),
          "error-callback": () => cb.current(null),
        });
      })
      .catch(() => cb.current(null));
    return () => {
      cancelled = true;
      if (id && window.turnstile) window.turnstile.remove(id);
    };
  }, [siteKey, lang]);

  return <div ref={ref} className={className} />;
}

export interface HubTagsInput {
  /** The Hub settings, or undefined while they load. Only gtm_id and ga4_id are read. */
  settings: { gtm_id?: string | null; ga4_id?: string | null } | null | undefined;
  /** The page language, sent with each page view. */
  lang: string;
  /** The current route (path + query), so a page view is sent on every client-side navigation. */
  route: string;
}

/**
 * Loads Google Tag Manager (or GA4) from the Hub settings and reports page views and contact clicks (tel:, mailto:,
 * WhatsApp). Router-agnostic: pass the route from react-router, TanStack Router or anything else.
 */
export function useHubTags({ settings, lang, route }: HubTagsInput): void {
  const tag = settings ? pickTag({ gtm_id: settings.gtm_id ?? undefined, ga4_id: settings.ga4_id ?? undefined }) : null;
  const kind = tag?.kind;
  const id = tag?.id;

  useEffect(() => {
    if (kind && id) loadTag({ kind, id });
  }, [kind, id]);

  // One page view per route, after the page has had a moment to set its title and language.
  useEffect(() => {
    if (!id) return;
    const t = window.setTimeout(() => trackPageView(lang), 300);
    return () => window.clearTimeout(t);
  }, [id, route, lang]);

  useEffect(() => {
    if (!id) return;
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      const ev = a ? contactClickEvent(a.getAttribute("href") ?? "") : null;
      if (ev) track({ ...ev, page_path: window.location.pathname });
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, [id]);
}

/** Component form of useHubTags, for sites that mount it once in the layout. */
export function HubTags(props: HubTagsInput) {
  useHubTags(props);
  return null;
}

/** For tests only. */
export const resetTurnstileForTest = () => {
  turnstileScript = null;
};
