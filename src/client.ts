import { captureAd, currentAd } from "./attribution.js";
import { track } from "./tags.js";

/** The Hub's production API. Sites can point elsewhere with `url` (e.g. a preview of the Hub). */
export const DEFAULT_HUB_URL = "https://judah-hub.vercel.app";

export type HubLang = "es" | "en";

export interface HubClientOptions {
  /** The site's public key in the Hub (not a secret: it only identifies the site). */
  siteKey: string;
  /** Hub API base URL. Defaults to DEFAULT_HUB_URL. A trailing slash is fine. */
  url?: string;
  /** Milliseconds before a request gives up. Defaults to 15 seconds. */
  timeoutMs?: number;
  /** For tests or server runtimes with their own fetch. */
  fetch?: typeof fetch;
}

/** A form submission. The Hub checks every field again, so this is only for the editor's help. */
export interface LeadInput {
  /** "newsletter" sign-ups are not counted as generate_lead conversions. Defaults to "form". */
  source?: "form" | "newsletter" | "chat" | "phone";
  /** The form's name on the site, e.g. "contact", "estimate", "appointment". Shown in the Hub and sent to analytics. */
  form?: string;
  /** Agency standard: first and last name are separate fields. */
  firstName?: string;
  lastName?: string;
  email?: string;
  /** E.164 (+14707074286, see toE164), or a local number together with phoneCountry. */
  phone?: string;
  phoneCountry?: string;
  /** What the visitor asked about. Kept in the lead and sent to analytics. */
  service?: string;
  message?: string;
  language?: HubLang;
  /** Cloudflare Turnstile token, when the site has the captcha on. */
  turnstileToken?: string | null;
  /** Honeypot: must stay empty for real visitors. */
  website?: string;
  /** The visitor ticked "you may contact me". */
  consentContact?: boolean;
}

/**
 * The Hub refused a request or could not be reached. `code` is the Hub's error, e.g. "invalid_phone",
 * "missing_name", "invalid_captcha", "too_many_requests", or "network" / "timeout" / "http_<status>".
 */
export class HubError extends Error {
  readonly code: string;
  readonly status?: number;
  constructor(code: string, status?: number) {
    super(code);
    this.name = "HubError";
    this.code = code;
    this.status = status;
  }
}

/** Public settings of the site (Hub panel > Configuración): brand, contact, captcha key and tag ids. Never secrets. */
export interface HubSettings {
  turnstile_site_key?: string;
  gtm_id?: string;
  ga4_id?: string;
  [key: string]: unknown;
}

/** GET /api/site: the site's settings and the live content of each module that is on. */
export interface HubSite {
  apiVersion?: number | string;
  site?: { name?: string; domain?: string | null; languages?: string[]; lang?: string | null };
  settings: HubSettings;
  /** Keys of the modules that are on, e.g. ["blog", "team", "testimonials"]. */
  modules: string[];
  /** data.<module> = that module's items, shaped by the Hub. */
  data: Record<string, unknown>;
}

export interface HubPostSummary {
  id: string;
  lang: HubLang;
  slug: string;
  title: string;
  excerpt?: string | null;
  cover_url?: string | null;
  published_at?: string | null;
  updated_at?: string | null;
  /** The same post in the other languages. */
  translations?: { lang: HubLang; slug: string }[] | null;
}

export interface HubPost extends HubPostSummary {
  body_md: string;
  /** Questions and answers found in the article (for FAQ structured data). */
  faq?: { q: string; a: string }[];
}

export interface HubClient {
  readonly url: string;
  readonly siteKey: string;
  /** Sends a lead (POST /api/leads). One retry on a network error. Throws HubError when it does not reach the Hub. */
  submitLead(lead: LeadInput): Promise<void>;
  /** Settings, modules and module data (GET /api/site). With `lang`, texts come in that language. */
  getSite<T = HubSite>(lang?: HubLang): Promise<T>;
  /** Only the public settings, e.g. for the captcha and the tags. */
  getSettings(): Promise<HubSettings>;
  /** Published blog posts, newest first. An empty list when the blog module is off. */
  getPosts(lang?: HubLang): Promise<HubPostSummary[]>;
  /** One published post, or null when there is none with that slug. */
  getPost(slug: string, lang?: HubLang): Promise<HubPost | null>;
  /**
   * One item of a module that has its own page (GET /api/m/{module}), e.g. a service area or a page, by its slug
   * in either language. Null when the module is off or the item is not published.
   */
  getItem<T = Record<string, unknown>>(module: string, slug: string, lang?: HubLang): Promise<T | null>;
  /** The messages of a chat conversation (GET /api/chat), to redraw it after a reload. Needs the chatbot module. */
  getChat(visitorToken: string, conversationId: string): Promise<ChatMessage[]>;
  /** Sends the visitor's message to the site chat (POST /api/chat) and returns the assistant's reply. */
  sendChat(input: ChatInput): Promise<ChatReply>;
}

/** One line of a site chat, as the visitor saw it. */
export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatInput {
  /** Anonymous random token kept in the visitor's browser (see chatVisitorToken). */
  visitorToken: string;
  /** The open conversation, or null/undefined to start one. */
  conversationId?: string | null;
  message: string;
  lang: HubLang;
}

export interface ChatReply {
  conversationId: string;
  reply: string;
  /** True when this turn booked a visit. */
  booked: boolean;
}

export function createHubClient(options: HubClientOptions): HubClient {
  const siteKey = options.siteKey.trim();
  if (!siteKey) throw new Error("hub-client: siteKey is required");
  const url = (options.url?.trim() || DEFAULT_HUB_URL).replace(/\/+$/, "");
  const timeoutMs = options.timeoutMs ?? 15_000;
  const doFetch = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  captureAd(); // now, before the visitor moves to another page and the address loses the ad

  async function request(path: string, init?: RequestInit, ms = timeoutMs): Promise<Response> {
    try {
      return await doFetch(`${url}${path}`, { ...init, signal: AbortSignal.timeout(Math.max(ms, timeoutMs)) });
    } catch (err) {
      const name = (err as { name?: string } | null)?.name;
      throw new HubError(name === "TimeoutError" || name === "AbortError" ? "timeout" : "network");
    }
  }

  async function fail(res: Response): Promise<never> {
    const body = (await res.json().catch(() => ({}))) as { error?: unknown };
    throw new HubError(typeof body.error === "string" ? body.error : `http_${res.status}`, res.status);
  }

  const query = (params: Record<string, string | undefined>) => {
    const q = new URLSearchParams({ siteKey });
    for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
    return q.toString();
  };

  async function getJson<T>(path: string): Promise<T> {
    const res = await request(path);
    if (!res.ok) await fail(res);
    return (await res.json()) as T;
  }

  return {
    url,
    siteKey,

    async submitLead(lead) {
      const { turnstileToken, ...rest } = lead;
      const body = JSON.stringify({
        ...rest,
        source: lead.source ?? "form",
        turnstileToken: turnstileToken || undefined,
        siteKey,
        page: typeof window !== "undefined" ? window.location.pathname : undefined,
        attribution: currentAd(),
      });
      const send = () => request("/api/leads", { method: "POST", headers: { "Content-Type": "application/json" }, body });
      let res: Response;
      try {
        res = await send();
      } catch (err) {
        // One retry on a dropped connection; never on a timeout, where the Hub may already have the lead.
        if (!(err instanceof HubError) || err.code !== "network") throw err;
        res = await send();
      }
      if (!res.ok) await fail(res);
      // Analytics get only the form, service and language: never the visitor's details.
      if ((lead.source ?? "form") === "form") {
        track({ event: "generate_lead", form: lead.form, service: lead.service || undefined, language: lead.language });
      }
    },

    async getSite<T = HubSite>(lang?: HubLang) {
      const site = await getJson<Partial<HubSite>>(`/api/site?${query({ lang })}`);
      return { ...site, settings: site.settings ?? {}, modules: site.modules ?? [], data: site.data ?? {} } as T;
    },

    async getSettings() {
      return (await this.getSite()).settings;
    },

    async getPosts(lang) {
      const res = await request(`/api/posts?${query({ lang })}`);
      if (res.status === 404) return []; // blog module off
      if (!res.ok) await fail(res);
      return ((await res.json()) as { posts?: HubPostSummary[] }).posts ?? [];
    },

    async getPost(slug, lang) {
      const res = await request(`/api/posts?${query({ lang, slug })}`);
      if (res.status === 404) return null;
      if (!res.ok) await fail(res);
      return ((await res.json()) as { post?: HubPost }).post ?? null;
    },

    async getItem<T = Record<string, unknown>>(module: string, slug: string, lang?: HubLang) {
      const res = await request(`/api/m/${encodeURIComponent(module)}?${query({ slug, lang })}`);
      if (res.status === 404) return null;
      if (!res.ok) await fail(res);
      return ((await res.json()) as { item?: T }).item ?? null;
    },

    async getChat(visitorToken, conversationId) {
      const data = await getJson<{ messages?: ChatMessage[] }>(`/api/chat?${query({ visitorToken, conversationId })}`);
      return (data.messages ?? []).filter((m) => m.role === "user" || m.role === "assistant");
    },

    async sendChat({ visitorToken, conversationId, message, lang }) {
      // No retry: the Hub may already have answered (and booked) when a connection drops.
      const res = await request("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          siteKey,
          visitorToken,
          ...(conversationId ? { conversationId } : {}),
          message: message.slice(0, 1000),
          lang,
          page: typeof window !== "undefined" ? window.location.pathname.slice(0, 300) : undefined,
          attribution: currentAd(),
        }),
      }, 60_000);
      if (!res.ok) await fail(res);
      return (await res.json()) as ChatReply;
    },
  };
}

const LEAD_MESSAGES = {
  es: {
    missing_name: "Escribe tu nombre y tu apellido.",
    missing_contact: "Déjanos tu correo o teléfono para poder responderte.",
    invalid_phone: "Revisa el número de teléfono.",
    invalid_email: "Revisa el correo electrónico.",
    missing_captcha: "Confirma que no eres un robot.",
    invalid_captcha: "No pudimos verificar el captcha. Inténtalo de nuevo.",
    too_many_requests: "Recibimos varios mensajes seguidos. Espera unos minutos e inténtalo de nuevo.",
    network: "No hay conexión. Revisa tu internet e inténtalo de nuevo.",
    timeout: "El envío tardó demasiado. Inténtalo de nuevo en un momento.",
  },
  en: {
    missing_name: "Please enter your first and last name.",
    missing_contact: "Leave us an email or a phone number so we can reply.",
    invalid_phone: "Please check the phone number.",
    invalid_email: "Please check the email address.",
    missing_captcha: "Please confirm you're not a robot.",
    invalid_captcha: "We couldn't verify the captcha. Please try again.",
    too_many_requests: "We got several messages in a row. Please wait a few minutes and try again.",
    network: "No connection. Check your internet and try again.",
    timeout: "Sending took too long. Please try again in a moment.",
  },
} as const;

export type LeadErrorCode = keyof (typeof LEAD_MESSAGES)["en"];

/** The visitor's message for a known lead error (or form check with that code), or null for anything else. */
export function knownLeadError(errOrCode: unknown, lang: HubLang): string | null {
  const code = errOrCode instanceof HubError ? errOrCode.code : typeof errOrCode === "string" ? errOrCode : "";
  return Object.hasOwn(LEAD_MESSAGES[lang], code) ? LEAD_MESSAGES[lang][code as LeadErrorCode] : null;
}

/** A short message for the visitor after a failed send, in their language, with a generic fallback. */
export function leadErrorMessage(err: unknown, lang: HubLang): string {
  return (
    knownLeadError(err, lang) ??
    (lang === "es" ? "No se pudo enviar el formulario. Inténtalo de nuevo." : "The form could not be sent. Please try again.")
  );
}

/** A text the Hub sends in both languages ({ es, en }) when /api/site is read without `lang`. */
export type HubText = string | Partial<Record<HubLang, string>>;

/** Picks the text for `lang`, falling back to the other language. */
export function hubText(v: HubText | null | undefined, lang: HubLang): string | undefined {
  if (!v) return undefined;
  if (typeof v === "string") return v || undefined;
  return v[lang] || v[lang === "en" ? "es" : "en"] || undefined;
}

/** The post's slug in each language, for the language switcher and hreflang links. */
export function translationSlugs(post: HubPostSummary | null | undefined): Partial<Record<HubLang, string>> {
  const out: Partial<Record<HubLang, string>> = {};
  if (!post) return out;
  out[post.lang] = post.slug;
  for (const t of post.translations ?? []) if (t?.lang && t.slug) out[t.lang] = t.slug;
  return out;
}
