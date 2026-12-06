export declare const GTM_ID: RegExp;
export declare const GA4_ID: RegExp;
type DataLayerEvent = Record<string, unknown> & {
    event: string;
};
declare global {
    interface Window {
        dataLayer?: unknown[];
        gtag?: (...args: unknown[]) => void;
    }
}
/** Which tag to load for these settings, or null for none. */
export declare function pickTag(settings: {
    gtm_id?: string;
    ga4_id?: string;
}): {
    kind: "gtm" | "ga4";
    id: string;
} | null;
/** Loads the tag once per page load. The id comes only from the Hub and is checked against its pattern first. */
export declare function loadTag(tag: {
    kind: "gtm" | "ga4";
    id: string;
}): void;
/** Sends an event to GTM (dataLayer) or GA4 (gtag). Does nothing when no tag is loaded. */
export declare function track(e: DataLayerEvent): void;
export declare const trackPageView: (lang: string) => void;
/** The event for a click on this link, or null when it is not a contact link. */
export declare function contactClickEvent(href: string): DataLayerEvent | null;
/** For tests only. */
export declare const resetTagsForTest: () => void;
export {};
