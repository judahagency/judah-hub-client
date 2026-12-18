import { useEffect, useRef, useState } from "react";
import { knownLeadError, type HubLang, type LeadInput } from "./client.js";
import { toE164, type PhoneCountry } from "./phone.js";
export { HubChat, useHubChatOn, type ChatSite, type HubChatColors, type HubChatProps } from "./chat-widget.js";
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
  /** Called when the check itself fails (after onToken(null)), e.g. to show a message. */
  onError?: () => void;
  /** Widget size. "flexible" fills the form's width. Defaults to Cloudflare's "normal". */
  size?: "normal" | "compact" | "flexible";
  className?: string;
}

/** Cloudflare Turnstile captcha. Change its `key` after each send to get a new token (each one works once). */
export function Turnstile({ siteKey, lang, onToken, onError, size, className }: TurnstileProps) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onToken);
  const errCb = useRef(onError);
  useEffect(() => {
    cb.current = onToken;
    errCb.current = onError;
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
          ...(size ? { size } : {}),
          callback: (t: string) => cb.current(t),
          "expired-callback": () => cb.current(null),
          "error-callback": () => {
            cb.current(null);
            errCb.current?.();
          },
        });
      })
      .catch(() => {
        cb.current(null);
        errCb.current?.();
      });
    return () => {
      cancelled = true;
      if (id && window.turnstile) window.turnstile.remove(id);
    };
  }, [siteKey, lang, size]);

  return <div ref={ref} className={className} />;
}

export interface HubTagsInput {
  /** The Hub settings, or undefined while they load. Only gtm_id and ga4_id are read. */
  settings: { gtm_id?: string | null; ga4_id?: string | null } | null | undefined;
  /**
   * The page language, sent with each page view. A function is read when the view is sent (300 ms after the route
   * changes), for sites where the page sets the language itself, e.g. from <html lang>.
   */
  lang: string | (() => string);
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
  const langRef = useRef(lang);
  useEffect(() => {
    langRef.current = lang;
  });
  const langKey = typeof lang === "string" ? lang : "";

  useEffect(() => {
    if (kind && id) loadTag({ kind, id });
  }, [kind, id]);

  // One page view per route, after the page has had a moment to set its title and language.
  useEffect(() => {
    if (!id) return;
    const t = window.setTimeout(() => {
      const l = langRef.current;
      trackPageView(typeof l === "function" ? l() : l);
    }, 300);
    return () => window.clearTimeout(t);
  }, [id, route, langKey]);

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

export interface ContactValues {
  firstName: string;
  lastName: string;
  email: string;
  phoneCountry: PhoneCountry;
  phone: string;
  /** Honeypot: hidden from people, bots fill it and the Hub drops the lead. */
  website: string;
}

export const EMPTY_CONTACT: ContactValues = { firstName: "", lastName: "", email: "", phoneCountry: "US", phone: "", website: "" };

/** The contact part of a lead, ready to spread into submitLead. */
export type ContactPayload = Required<Pick<LeadInput, "firstName" | "lastName" | "website">> &
  Pick<LeadInput, "email" | "phone" | "phoneCountry" | "turnstileToken">;

/**
 * Shared state and checks for a contact form (agency standard): first and last name (required), email or phone,
 * phone sent in E.164, and the Turnstile captcha when the Hub has a site key for it (pass it from the settings;
 * null or undefined means no captcha).
 */
export function useLeadContact(lang: HubLang, turnstileSiteKey?: string | null) {
  const [values, setValues] = useState<ContactValues>(EMPTY_CONTACT);
  const [token, setToken] = useState<string | null>(null);
  const [captchaRound, setCaptchaRound] = useState(0);
  const siteKey = turnstileSiteKey || null;

  const set = <K extends keyof ContactValues>(key: K, value: ContactValues[K]) => setValues((v) => ({ ...v, [key]: value }));

  /** The contact part of the lead, or the message to show when something is missing or wrong. */
  const build = (): { payload: ContactPayload } | { error: string } => {
    const fail = (code: string) => ({ error: knownLeadError(code, lang)! });
    const firstName = values.firstName.trim();
    const lastName = values.lastName.trim();
    const email = values.email.trim();
    if (!firstName || !lastName) return fail("missing_name");
    if (!email && !values.phone.trim()) return fail("missing_contact");
    let phone: string | undefined;
    if (values.phone.trim()) {
      const e164 = toE164(values.phone, values.phoneCountry);
      if (!e164) return fail("invalid_phone");
      phone = e164;
    }
    if (siteKey && !token) return fail("missing_captcha");
    return {
      payload: {
        firstName,
        lastName,
        email: email || undefined,
        phone,
        phoneCountry: phone ? values.phoneCountry : undefined,
        website: values.website,
        turnstileToken: token ?? undefined,
      },
    };
  };

  /** Message for an error from submitLead, or null so the form shows its own generic one. */
  const errorMessage = (e: unknown): string | null => knownLeadError(e, lang);

  /** After each send (ok or not): a Turnstile token works only once. */
  const resetCaptcha = () => {
    setToken(null);
    setCaptchaRound((n) => n + 1);
  };

  const reset = () => {
    setValues(EMPTY_CONTACT);
    resetCaptcha();
  };

  return { values, set, build, errorMessage, reset, resetCaptcha, turnstileSiteKey: siteKey, setToken, captchaRound };
}

export type LeadContact = ReturnType<typeof useLeadContact>;

/** For tests only. */
export const resetTurnstileForTest = () => {
  turnstileScript = null;
};
