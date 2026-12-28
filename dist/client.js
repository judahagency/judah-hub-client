import { captureAd, currentAd } from "./attribution.js";
import { track } from "./tags.js";
/** The Hub's production API. Sites can point elsewhere with `url` (e.g. a preview of the Hub). */
export const DEFAULT_HUB_URL = "https://judah-hub.vercel.app";
/**
 * The Hub refused a request or could not be reached. `code` is the Hub's error, e.g. "invalid_phone",
 * "missing_name", "invalid_captcha", "too_many_requests", or "network" / "timeout" / "http_<status>".
 */
export class HubError extends Error {
    code;
    status;
    constructor(code, status) {
        super(code);
        this.name = "HubError";
        this.code = code;
        this.status = status;
    }
}
export function createHubClient(options) {
    const siteKey = options.siteKey.trim();
    if (!siteKey)
        throw new Error("hub-client: siteKey is required");
    const url = (options.url?.trim() || DEFAULT_HUB_URL).replace(/\/+$/, "");
    const timeoutMs = options.timeoutMs ?? 15_000;
    const doFetch = options.fetch ?? ((...args) => fetch(...args));
    captureAd(); // now, before the visitor moves to another page and the address loses the ad
    async function request(path, init, ms = timeoutMs) {
        try {
            return await doFetch(`${url}${path}`, { ...init, signal: AbortSignal.timeout(Math.max(ms, timeoutMs)) });
        }
        catch (err) {
            const name = err?.name;
            throw new HubError(name === "TimeoutError" || name === "AbortError" ? "timeout" : "network");
        }
    }
    async function fail(res) {
        const body = (await res.json().catch(() => ({})));
        throw new HubError(typeof body.error === "string" ? body.error : `http_${res.status}`, res.status);
    }
    const query = (params) => {
        const q = new URLSearchParams({ siteKey });
        for (const [k, v] of Object.entries(params))
            if (v)
                q.set(k, v);
        return q.toString();
    };
    async function getJson(path) {
        const res = await request(path);
        if (!res.ok)
            await fail(res);
        return (await res.json());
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
            let res;
            try {
                res = await send();
            }
            catch (err) {
                // One retry on a dropped connection; never on a timeout, where the Hub may already have the lead.
                if (!(err instanceof HubError) || err.code !== "network")
                    throw err;
                res = await send();
            }
            if (!res.ok)
                await fail(res);
            // Analytics get only the form, service and language: never the visitor's details.
            if ((lead.source ?? "form") === "form") {
                track({ event: "generate_lead", form: lead.form, service: lead.service || undefined, language: lead.language });
            }
        },
        async getSite(lang) {
            const site = await getJson(`/api/site?${query({ lang })}`);
            return { ...site, settings: site.settings ?? {}, modules: site.modules ?? [], data: site.data ?? {} };
        },
        async getSettings() {
            return (await this.getSite()).settings;
        },
        async getPosts(lang) {
            const res = await request(`/api/posts?${query({ lang })}`);
            if (res.status === 404)
                return []; // blog module off
            if (!res.ok)
                await fail(res);
            return (await res.json()).posts ?? [];
        },
        async getPost(slug, lang) {
            const res = await request(`/api/posts?${query({ lang, slug })}`);
            if (res.status === 404)
                return null;
            if (!res.ok)
                await fail(res);
            return (await res.json()).post ?? null;
        },
        async getItem(module, slug, lang) {
            const res = await request(`/api/m/${encodeURIComponent(module)}?${query({ slug, lang })}`);
            if (res.status === 404)
                return null;
            if (!res.ok)
                await fail(res);
            return (await res.json()).item ?? null;
        },
        async getChat(visitorToken, conversationId) {
            const data = await getJson(`/api/chat?${query({ visitorToken, conversationId })}`);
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
            if (!res.ok)
                await fail(res);
            return (await res.json());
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
};
/** The visitor's message for a known lead error (or form check with that code), or null for anything else. */
export function knownLeadError(errOrCode, lang) {
    const code = errOrCode instanceof HubError ? errOrCode.code : typeof errOrCode === "string" ? errOrCode : "";
    return Object.hasOwn(LEAD_MESSAGES[lang], code) ? LEAD_MESSAGES[lang][code] : null;
}
/** A short message for the visitor after a failed send, in their language, with a generic fallback. */
export function leadErrorMessage(err, lang) {
    return (knownLeadError(err, lang) ??
        (lang === "es" ? "No se pudo enviar el formulario. Inténtalo de nuevo." : "The form could not be sent. Please try again."));
}
/** Picks the text for `lang`, falling back to the other language. */
export function hubText(v, lang) {
    if (!v)
        return undefined;
    if (typeof v === "string")
        return v || undefined;
    return v[lang] || v[lang === "en" ? "es" : "en"] || undefined;
}
/** The post's slug in each language, for the language switcher and hreflang links. */
export function translationSlugs(post) {
    const out = {};
    if (!post)
        return out;
    out[post.lang] = post.slug;
    for (const t of post.translations ?? [])
        if (t?.lang && t.slug)
            out[t.lang] = t.slug;
    return out;
}
