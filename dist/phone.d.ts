/** Countries offered next to the phone field. A number typed with its own "+code" works from anywhere. */
export declare const PHONE_COUNTRIES: readonly [{
    readonly code: "US";
    readonly flag: "🇺🇸";
    readonly dial: "+1";
    readonly name: {
        readonly es: "Estados Unidos";
        readonly en: "United States";
    };
}, {
    readonly code: "CO";
    readonly flag: "🇨🇴";
    readonly dial: "+57";
    readonly name: {
        readonly es: "Colombia";
        readonly en: "Colombia";
    };
}];
export type PhoneCountry = (typeof PHONE_COUNTRIES)[number]["code"];
/**
 * What the visitor typed -> E.164 (+14707074286), the format GoHighLevel and WhatsApp expect.
 * Returns null when it is not a valid number for that country.
 */
export declare function toE164(raw: string, country?: PhoneCountry): string | null;
