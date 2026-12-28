declare const FIELDS: readonly ["gclid", "gbraid", "wbraid", "fbclid", "utm_source", "utm_medium", "utm_campaign", "utm_id"];
export type AdAttribution = Partial<Record<(typeof FIELDS)[number], string>> & {
    landing: string;
    at: string;
};
/** Keeps the ad in the current address, if there is one. Any other visit leaves the last ad as it was. */
export declare function captureAd(now?: Date): void;
/** The last ad that brought this browser, or undefined when there was none in the last 30 days. */
export declare function currentAd(now?: Date): AdAttribution | undefined;
/** Tests start without an ad. */
export declare function resetAdForTest(): void;
export {};
