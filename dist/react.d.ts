declare global {
    interface Window {
        turnstile?: {
            render: (el: HTMLElement, opts: Record<string, unknown>) => string;
            remove: (id: string) => void;
        };
    }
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
export declare function Turnstile({ siteKey, lang, onToken, className }: TurnstileProps): import("react").JSX.Element;
export interface HubTagsInput {
    /** The Hub settings, or undefined while they load. Only gtm_id and ga4_id are read. */
    settings: {
        gtm_id?: string | null;
        ga4_id?: string | null;
    } | null | undefined;
    /** The page language, sent with each page view. */
    lang: string;
    /** The current route (path + query), so a page view is sent on every client-side navigation. */
    route: string;
}
/**
 * Loads Google Tag Manager (or GA4) from the Hub settings and reports page views and contact clicks (tel:, mailto:,
 * WhatsApp). Router-agnostic: pass the route from react-router, TanStack Router or anything else.
 */
export declare function useHubTags({ settings, lang, route }: HubTagsInput): void;
/** Component form of useHubTags, for sites that mount it once in the layout. */
export declare function HubTags(props: HubTagsInput): null;
/** For tests only. */
export declare const resetTurnstileForTest: () => void;
