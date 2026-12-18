import { type HubLang } from "./client.js";
/** 64 random hex characters. */
export declare function newChatToken(): string;
/** This browser's chat token, made the first time. */
export declare function chatVisitorToken(): string;
export declare const savedChatConversation: () => string | null;
export declare function saveChatConversation(id: string | null): void;
/** What the visitor reads when the chat can't answer, always with the phone to call instead. */
export declare function chatErrorMessage(err: unknown, lang: HubLang, phone: string): string;
/** "+1 (762) 259-9794" -> "tel:+17622599794". */
export declare const telLink: (phone: string) => string;
/** "+1 (762) 259-9794" -> "https://wa.me/17622599794". */
export declare const whatsappLink: (phone: string) => string;
