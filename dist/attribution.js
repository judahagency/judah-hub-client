/**
 * Which ad the visitor came from. Ads add their campaign to the landing address; the browser keeps it for 30 days, so a lead
 * sent pages or days later still says which campaign brought it. The Hub checks it again (its `lib/attribution.ts`).
 * Only the ad's own marks are kept, nothing about the visitor.
 */
const KEY = "judah-ad";
/** Same limit as the Hub. */
const MAX_AGE_DAYS = 30;
const CLICK_IDS = ["gclid", "gbraid", "wbraid"];
const FIELDS = [...CLICK_IDS, "fbclid", "utm_source", "utm_medium", "utm_campaign", "utm_id"];
const PAID = /^(cpc|ppc|paid|paidsearch|paidsocial|paid[_-](search|social)|display|cpm)$/i;
let memory = null;
function storage() {
    try {
        return typeof window === "undefined" ? null : window.localStorage;
    }
    catch {
        return null; // private mode or blocked storage: kept only while the page is open
    }
}
/** Keeps the ad in the current address, if there is one. Any other visit leaves the last ad as it was. */
export function captureAd(now = new Date()) {
    if (typeof window === "undefined")
        return;
    const q = new URLSearchParams(window.location.search);
    // fbclid alone is not an ad: Facebook adds it to every link, posts included
    if (!CLICK_IDS.some((k) => q.get(k)) && !PAID.test(q.get("utm_medium") ?? ""))
        return;
    const ad = { landing: window.location.pathname.slice(0, 300), at: now.toISOString() };
    for (const k of FIELDS) {
        const v = q.get(k)?.trim();
        if (v)
            ad[k] = v.slice(0, 300);
    }
    memory = ad;
    try {
        storage()?.setItem(KEY, JSON.stringify(ad));
    }
    catch {
        // storage full: memory is enough for this page
    }
}
/** The last ad that brought this browser, or undefined when there was none in the last 30 days. */
export function currentAd(now = new Date()) {
    let ad = memory;
    try {
        ad = JSON.parse(storage()?.getItem(KEY) ?? "null") ?? memory;
    }
    catch {
        // not ours or damaged: use what this page saw
    }
    const age = ad ? now.getTime() - Date.parse(ad.at) : NaN;
    return ad && age <= MAX_AGE_DAYS * 86_400_000 ? ad : undefined;
}
/** Tests start without an ad. */
export function resetAdForTest() {
    memory = null;
    storage()?.removeItem(KEY);
}
