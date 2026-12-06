import { jsx as _jsx } from "react/jsx-runtime";
import { useEffect, useRef } from "react";
import { contactClickEvent, loadTag, pickTag, track, trackPageView } from "./tags.js";
const TURNSTILE_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let turnstileScript = null;
/** Loads Cloudflare's script once for the whole site. */
function loadTurnstile() {
    if (window.turnstile)
        return Promise.resolve();
    turnstileScript ??= new Promise((resolve, reject) => {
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
/** Cloudflare Turnstile captcha. Change its `key` after each send to get a new token (each one works once). */
export function Turnstile({ siteKey, lang, onToken, className }) {
    const ref = useRef(null);
    const cb = useRef(onToken);
    useEffect(() => {
        cb.current = onToken;
    });
    useEffect(() => {
        let id = null;
        let cancelled = false;
        loadTurnstile()
            .then(() => {
            if (cancelled || !ref.current || !window.turnstile)
                return;
            id = window.turnstile.render(ref.current, {
                sitekey: siteKey,
                language: lang,
                callback: (t) => cb.current(t),
                "expired-callback": () => cb.current(null),
                "error-callback": () => cb.current(null),
            });
        })
            .catch(() => cb.current(null));
        return () => {
            cancelled = true;
            if (id && window.turnstile)
                window.turnstile.remove(id);
        };
    }, [siteKey, lang]);
    return _jsx("div", { ref: ref, className: className });
}
/**
 * Loads Google Tag Manager (or GA4) from the Hub settings and reports page views and contact clicks (tel:, mailto:,
 * WhatsApp). Router-agnostic: pass the route from react-router, TanStack Router or anything else.
 */
export function useHubTags({ settings, lang, route }) {
    const tag = settings ? pickTag({ gtm_id: settings.gtm_id ?? undefined, ga4_id: settings.ga4_id ?? undefined }) : null;
    const kind = tag?.kind;
    const id = tag?.id;
    useEffect(() => {
        if (kind && id)
            loadTag({ kind, id });
    }, [kind, id]);
    // One page view per route, after the page has had a moment to set its title and language.
    useEffect(() => {
        if (!id)
            return;
        const t = window.setTimeout(() => trackPageView(lang), 300);
        return () => window.clearTimeout(t);
    }, [id, route, lang]);
    useEffect(() => {
        if (!id)
            return;
        const onClick = (e) => {
            const a = e.target?.closest?.("a[href]");
            const ev = a ? contactClickEvent(a.getAttribute("href") ?? "") : null;
            if (ev)
                track({ ...ev, page_path: window.location.pathname });
        };
        document.addEventListener("click", onClick, { capture: true });
        return () => document.removeEventListener("click", onClick, { capture: true });
    }, [id]);
}
/** Component form of useHubTags, for sites that mount it once in the layout. */
export function HubTags(props) {
    useHubTags(props);
    return null;
}
/** For tests only. */
export const resetTurnstileForTest = () => {
    turnstileScript = null;
};
