import { HubError, type HubLang } from "./client.js";

/**
 * Browser helpers for the site chat (Hub chatbot module). The visitor keeps an anonymous random token and the open
 * conversation id in localStorage, so a reload continues the same chat. Nothing personal is stored in the browser.
 */
const TOKEN_KEY = "judah-chat-token";
const CONVERSATION_KEY = "judah-chat-conversation";

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // private mode or blocked storage: the chat still works, it just doesn't survive a reload
  }
}

/** 64 random hex characters. */
export function newChatToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

let memoryToken: string | null = null;

/** This browser's chat token, made the first time. */
export function chatVisitorToken(): string {
  const s = storage();
  const saved = s?.getItem(TOKEN_KEY) ?? memoryToken;
  if (saved && /^[a-f0-9]{32,128}$/.test(saved)) return saved;
  const token = newChatToken();
  memoryToken = token;
  s?.setItem(TOKEN_KEY, token);
  return token;
}

export const savedChatConversation = (): string | null => storage()?.getItem(CONVERSATION_KEY) ?? null;

export function saveChatConversation(id: string | null): void {
  const s = storage();
  if (!s) return;
  if (id) s.setItem(CONVERSATION_KEY, id);
  else s.removeItem(CONVERSATION_KEY);
}

/** What the visitor reads when the chat can't answer, always with the phone to call instead. */
export function chatErrorMessage(err: unknown, lang: HubLang, phone: string): string {
  const code = err instanceof HubError ? err.code : typeof err === "string" ? err : "network";
  const es = lang === "es";
  if (code === "conversation_full") {
    return es
      ? `Esta conversación llegó a su límite. Empieza una nueva o llámanos al ${phone}.`
      : `This chat reached its limit. Start a new one or call us at ${phone}.`;
  }
  if (code === "too_many_requests" || code === "chat_busy") {
    return es ? `El chat está ocupado en este momento. Llámanos al ${phone}.` : `The chat is busy right now. Please call us at ${phone}.`;
  }
  return es ? `No pudimos responder en este momento. Llámanos al ${phone}.` : `We couldn't answer right now. Please call us at ${phone}.`;
}

/** "+1 (762) 259-9794" -> "tel:+17622599794". */
export const telLink = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;
/** "+1 (762) 259-9794" -> "https://wa.me/17622599794". */
export const whatsappLink = (phone: string) => `https://wa.me/${phone.replace(/\D/g, "")}`;
