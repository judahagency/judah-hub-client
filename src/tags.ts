/*
 * Tracking tags set in the Hub panel (Configuración > Integraciones), for the agency's and the client's marketing.
 *
 * - Google Tag Manager (gtm_id) is the main one: with it set, only GTM loads, and GA4, Meta Pixel, Google Ads and
 *   the rest are configured inside the GTM container (so nothing is counted twice).
 * - Without GTM, a Google Analytics id (ga4_id) loads GA4 directly.
 *
 * The site pushes these events to the dataLayer (GTM triggers can use them; GA4 gets them as events):
 *   page_view       on every route change (this is a single-page app, so GTM's own page view fires only once)
 *   generate_lead   after a form reaches the Hub (form name from the site); never with the person's data
 *   click_to_call   on a tel: link        whatsapp_click  on a wa.me / WhatsApp link
 *   email_click     on a mailto: link
 */

export const GTM_ID = /^GTM-[A-Z0-9]{4,20}$/;
export const GA4_ID = /^G-[A-Z0-9]{4,20}$/;

type DataLayerEvent = Record<string, unknown> & { event: string };

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/** Which tag to load for these settings, or null for none. */
export function pickTag(settings: { gtm_id?: string; ga4_id?: string }): { kind: "gtm" | "ga4"; id: string } | null {
  const gtm = settings.gtm_id?.trim().toUpperCase();
  if (gtm && GTM_ID.test(gtm)) return { kind: "gtm", id: gtm };
  const ga4 = settings.ga4_id?.trim().toUpperCase();
  if (ga4 && GA4_ID.test(ga4)) return { kind: "ga4", id: ga4 };
  return null;
}

let loaded: string | null = null;
let mode: "gtm" | "ga4" | null = null;

function addScript(src: string) {
  const s = document.createElement("script");
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

/** Loads the tag once per page load. The id comes only from the Hub and is checked against its pattern first. */
export function loadTag(tag: { kind: "gtm" | "ga4"; id: string }): void {
  if (loaded || typeof window === "undefined") return;
  loaded = tag.id;
  mode = tag.kind;
  window.dataLayer = window.dataLayer ?? [];
  if (tag.kind === "gtm") {
    window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    addScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tag.id)}`);
  } else {
    // gtag needs the `arguments` object itself in the dataLayer, not an array.
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments);
    };
    window.gtag("js", new Date());
    // Page views are sent by trackPageView on each route change.
    window.gtag("config", tag.id, { send_page_view: false });
    addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tag.id)}`);
  }
}

/** Sends an event to GTM (dataLayer) or GA4 (gtag). Does nothing when no tag is loaded. */
export function track(e: DataLayerEvent): void {
  if (!mode || typeof window === "undefined") return;
  if (mode === "gtm") window.dataLayer?.push(e);
  else {
    const { event, ...params } = e;
    window.gtag?.("event", event, params);
  }
}

export const trackPageView = (lang: string) =>
  track({
    event: "page_view",
    page_location: window.location.href,
    page_path: window.location.pathname + window.location.search,
    page_title: document.title,
    language: lang,
  });

/** The event for a click on this link, or null when it is not a contact link. */
export function contactClickEvent(href: string): DataLayerEvent | null {
  const h = href.trim().toLowerCase();
  if (h.startsWith("tel:")) return { event: "click_to_call", link_url: href };
  if (h.startsWith("mailto:")) return { event: "email_click", link_url: href.split("?")[0] };
  if (/^https?:\/\/(wa\.me|api\.whatsapp\.com|(www\.)?whatsapp\.com)\//.test(h)) return { event: "whatsapp_click", link_url: href.split("?")[0] };
  return null;
}

/** For tests only. */
export const resetTagsForTest = () => {
  loaded = null;
  mode = null;
};
