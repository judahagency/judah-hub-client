import { parsePhoneNumberFromString } from "libphonenumber-js/min";
/** Countries offered next to the phone field. A number typed with its own "+code" works from anywhere. */
export const PHONE_COUNTRIES = [
    { code: "US", flag: "🇺🇸", dial: "+1", name: { es: "Estados Unidos", en: "United States" } },
    { code: "CO", flag: "🇨🇴", dial: "+57", name: { es: "Colombia", en: "Colombia" } },
];
/**
 * What the visitor typed -> E.164 (+14707074286), the format GoHighLevel and WhatsApp expect.
 * Returns null when it is not a valid number for that country.
 */
export function toE164(raw, country = "US") {
    const p = parsePhoneNumberFromString(raw.trim(), country);
    return p && p.isValid() ? p.number : null;
}
