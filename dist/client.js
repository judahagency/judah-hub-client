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
    async function request(path, init) {
        try {
            return await doFetch(`${url}${path}`, { ...init, signal: AbortSignal.timeout(timeoutMs) });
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
    };
}
/** A short message for the visitor after a failed send, in their language. */
export function leadErrorMessage(err, lang) {
    const code = err instanceof HubError ? err.code : "";
    const es = lang === "es";
    switch (code) {
        case "invalid_phone":
            return es ? "El número de teléfono no es válido." : "The phone number is not valid.";
        case "invalid_email":
            return es ? "El correo no es válido." : "The email is not valid.";
        case "missing_name":
            return es ? "Escribe tu nombre y apellido." : "Please enter your first and last name.";
        case "missing_contact":
            return es ? "Escribe tu correo o tu teléfono." : "Please enter your email or phone.";
        case "missing_captcha":
        case "invalid_captcha":
            return es ? "Completa la verificación e inténtalo de nuevo." : "Please complete the check and try again.";
        case "too_many_requests":
            return es ? "Demasiados envíos. Intenta en unos minutos." : "Too many submissions. Try again in a few minutes.";
        case "network":
        case "timeout":
            return es ? "No hay conexión. Revisa tu internet e inténtalo de nuevo." : "No connection. Check your internet and try again.";
        default:
            return es ? "No se pudo enviar el formulario. Inténtalo de nuevo." : "The form could not be sent. Please try again.";
    }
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
