import { jsx as _jsx } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { knownLeadError } from "./client.js";
import { toE164 } from "./phone.js";
export { HubChat, useHubChatOn } from "./chat-widget.js";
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
export function Turnstile({ siteKey, lang, onToken, onError, size, className }) {
    const ref = useRef(null);
    const cb = useRef(onToken);
    const errCb = useRef(onError);
    useEffect(() => {
        cb.current = onToken;
        errCb.current = onError;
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
                ...(size ? { size } : {}),
                callback: (t) => cb.current(t),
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
            if (id && window.turnstile)
                window.turnstile.remove(id);
        };
    }, [siteKey, lang, size]);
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
    const langRef = useRef(lang);
    useEffect(() => {
        langRef.current = lang;
    });
    const langKey = typeof lang === "string" ? lang : "";
    useEffect(() => {
        if (kind && id)
            loadTag({ kind, id });
    }, [kind, id]);
    // One page view per route, after the page has had a moment to set its title and language.
    useEffect(() => {
        if (!id)
            return;
        const t = window.setTimeout(() => {
            const l = langRef.current;
            trackPageView(typeof l === "function" ? l() : l);
        }, 300);
        return () => window.clearTimeout(t);
    }, [id, route, langKey]);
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
export const EMPTY_CONTACT = { firstName: "", lastName: "", email: "", phoneCountry: "US", phone: "", website: "" };
/**
 * Shared state and checks for a contact form (agency standard): first and last name (required), email or phone,
 * phone sent in E.164, and the Turnstile captcha when the Hub has a site key for it (pass it from the settings;
 * null or undefined means no captcha).
 */
export function useLeadContact(lang, turnstileSiteKey) {
    const [values, setValues] = useState(EMPTY_CONTACT);
    const [token, setToken] = useState(null);
    const [captchaRound, setCaptchaRound] = useState(0);
    const siteKey = turnstileSiteKey || null;
    const set = (key, value) => setValues((v) => ({ ...v, [key]: value }));
    /** The contact part of the lead, or the message to show when something is missing or wrong. */
    const build = () => {
        const fail = (code) => ({ error: knownLeadError(code, lang) });
        const firstName = values.firstName.trim();
        const lastName = values.lastName.trim();
        const email = values.email.trim();
        if (!firstName || !lastName)
            return fail("missing_name");
        if (!email && !values.phone.trim())
            return fail("missing_contact");
        let phone;
        if (values.phone.trim()) {
            const e164 = toE164(values.phone, values.phoneCountry);
            if (!e164)
                return fail("invalid_phone");
            phone = e164;
        }
        if (siteKey && !token)
            return fail("missing_captcha");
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
    const errorMessage = (e) => knownLeadError(e, lang);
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
/** For tests only. */
export const resetTurnstileForTest = () => {
    turnstileScript = null;
};
