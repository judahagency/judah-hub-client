import { type HubClient, type HubLang } from "./client.js";
/** Colors of the chat, to match the site. Any CSS color. */
export interface HubChatColors {
    /** Button, header and the visitor's bubbles. */
    accent?: string;
    /** Text on the accent color. */
    onAccent?: string;
    /** Panel background. */
    background?: string;
    /** Panel text. */
    text?: string;
    /** Assistant bubbles. */
    bubble?: string;
    /** Lines and the input border. */
    border?: string;
}
export interface HubChatProps {
    client: HubClient;
    /**
     * The site from client.getSite(lang), when the page already has it. Left out (or undefined), HubChat loads it
     * itself. Nothing shows unless "chatbot" is in its modules.
     */
    site?: ChatSite | null;
    lang: HubLang;
    colors?: HubChatColors;
    /** Phone for the call button and error messages, when the Hub settings have none. */
    phone?: string;
    /** WhatsApp number, when the Hub settings have none. Without one, no WhatsApp button shows. */
    whatsapp?: string;
    /** Distance from the bottom-right corner, in px. Default 24. */
    offset?: number;
    /** Distance from the bottom on phones (under 768 px), e.g. above a sticky call bar. Default: offset. */
    mobileOffset?: number;
    /** z-index of the button and panel. Default 50. */
    zIndex?: number;
}
/** The parts of GET /api/site the chat reads. */
export interface ChatSite {
    modules?: string[];
    settings?: {
        phone?: unknown;
        whatsapp?: unknown;
    };
    data?: {
        chatbot?: unknown;
    };
}
/**
 * True when the site chat is on for the site (loads the site once, shared with HubChat). For a site's own floating
 * WhatsApp button: hide it when this is true, since the chat panel has WhatsApp inside.
 */
export declare function useHubChatOn(client: HubClient, lang: HubLang): boolean;
/**
 * The site chat (Hub chatbot module): a floating button that opens a chat with the site's AI assistant, which answers
 * questions and books visits. Self-styled (no CSS framework needed); colors come from `colors`. Shows nothing unless
 * the chatbot module is on for the site. Texts in the panel (Chatbot > Chat) override the built-in ones.
 */
export declare function HubChat({ client, site: givenSite, lang, colors, phone, whatsapp, offset, mobileOffset, zIndex }: HubChatProps): import("react").JSX.Element | null;
