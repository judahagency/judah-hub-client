import { type HubLang, type LeadInput } from "./client.js";
import { type PhoneCountry } from "./phone.js";
export { HubChat, useHubChatOn, type ChatSite, type HubChatColors, type HubChatProps } from "./chat-widget.js";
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
    /** Called when the check itself fails (after onToken(null)), e.g. to show a message. */
    onError?: () => void;
    /** Widget size. "flexible" fills the form's width. Defaults to Cloudflare's "normal". */
    size?: "normal" | "compact" | "flexible";
    className?: string;
}
/** Cloudflare Turnstile captcha. Change its `key` after each send to get a new token (each one works once). */
export declare function Turnstile({ siteKey, lang, onToken, onError, size, className }: TurnstileProps): import("react").JSX.Element;
export interface HubTagsInput {
    /** The Hub settings, or undefined while they load. Only gtm_id and ga4_id are read. */
    settings: {
        gtm_id?: string | null;
        ga4_id?: string | null;
    } | null | undefined;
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
export declare function useHubTags({ settings, lang, route }: HubTagsInput): void;
/** Component form of useHubTags, for sites that mount it once in the layout. */
export declare function HubTags(props: HubTagsInput): null;
export interface ContactValues {
    firstName: string;
    lastName: string;
    email: string;
    phoneCountry: PhoneCountry;
    phone: string;
    /** Honeypot: hidden from people, bots fill it and the Hub drops the lead. */
    website: string;
}
export declare const EMPTY_CONTACT: ContactValues;
/** The contact part of a lead, ready to spread into submitLead. */
export type ContactPayload = Required<Pick<LeadInput, "firstName" | "lastName" | "website">> & Pick<LeadInput, "email" | "phone" | "phoneCountry" | "turnstileToken">;
/**
 * Shared state and checks for a contact form (agency standard): first and last name (required), email or phone,
 * phone sent in E.164, and the Turnstile captcha when the Hub has a site key for it (pass it from the settings;
 * null or undefined means no captcha).
 */
export declare function useLeadContact(lang: HubLang, turnstileSiteKey?: string | null): {
    values: ContactValues;
    set: <K extends keyof ContactValues>(key: K, value: ContactValues[K]) => void;
    build: () => {
        payload: ContactPayload;
    } | {
        error: string;
    };
    errorMessage: (e: unknown) => string | null;
    reset: () => void;
    resetCaptcha: () => void;
    turnstileSiteKey: string | null;
    setToken: import("react").Dispatch<import("react").SetStateAction<string | null>>;
    captchaRound: number;
};
export type LeadContact = ReturnType<typeof useLeadContact>;
/** For tests only. */
export declare const resetTurnstileForTest: () => void;
