import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { hubText, type ChatMessage, type HubClient, type HubLang, type HubText } from "./client.js";
import { chatErrorMessage, chatVisitorToken, saveChatConversation, savedChatConversation, telLink, whatsappLink } from "./chat.js";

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
  settings?: { phone?: unknown; whatsapp?: unknown };
  data?: { chatbot?: unknown };
}

// One request per client and language for the whole page, shared by every HubChat.
const siteCache = new WeakMap<HubClient, Map<HubLang, Promise<ChatSite | null>>>();

function loadSite(client: HubClient, lang: HubLang): Promise<ChatSite | null> {
  let byLang = siteCache.get(client);
  if (!byLang) siteCache.set(client, (byLang = new Map()));
  const cached = byLang.get(lang);
  if (cached) return cached;
  const map = byLang;
  const p: Promise<ChatSite | null> = client.getSite<ChatSite>(lang).catch(() => {
    map.delete(lang); // try again on the next mount
    return null; // no chat is better than a broken page
  });
  map.set(lang, p);
  return p;
}

/**
 * True when the site chat is on for the site (loads the site once, shared with HubChat). For a site's own floating
 * WhatsApp button: hide it when this is true, since the chat panel has WhatsApp inside.
 */
export function useHubChatOn(client: HubClient, lang: HubLang): boolean {
  return !!useChatSite(client, lang, undefined)?.modules?.includes("chatbot");
}

/** The given site, or the one HubChat loads itself when none is given. */
function useChatSite(client: HubClient, lang: HubLang, given: ChatSite | null | undefined): ChatSite | null | undefined {
  const [loaded, setLoaded] = useState<ChatSite | null>();
  const needed = given === undefined;
  useEffect(() => {
    if (!needed) return;
    let live = true;
    loadSite(client, lang).then((s) => live && setLoaded(s));
    return () => {
      live = false;
    };
  }, [client, lang, needed]);
  return needed ? loaded : given;
}

const DEFAULT_COLORS: Required<HubChatColors> = {
  accent: "#111827",
  onAccent: "#ffffff",
  background: "#ffffff",
  text: "#111827",
  bubble: "#f3f4f6",
  border: "#e5e7eb",
};

const STYLE_ID = "jh-chat-style";
const CSS = `
.jh-chat-launch,.jh-chat-panel{position:fixed;right:var(--jh-offset);z-index:var(--jh-z);font-family:inherit;box-sizing:border-box}
.jh-chat-launch{bottom:var(--jh-offset);display:flex;align-items:center;gap:8px;height:48px;padding:0 16px;border:0;border-radius:999px;background:var(--jh-accent);color:var(--jh-on-accent);font-size:14px;font-weight:600;box-shadow:0 10px 25px rgba(0,0,0,.25);cursor:pointer;transition:transform .15s}
.jh-chat-launch:hover{transform:scale(1.04)}
.jh-chat-launch:focus-visible,.jh-chat-panel button:focus-visible,.jh-chat-panel a:focus-visible,.jh-chat-panel textarea:focus-visible{outline:2px solid var(--jh-accent);outline-offset:2px}
.jh-chat-panel{bottom:var(--jh-offset);width:384px;max-width:calc(100vw - 24px);max-height:min(36rem,calc(100dvh - 24px));display:flex;flex-direction:column;overflow:hidden;border:1px solid var(--jh-border);border-radius:16px;background:var(--jh-bg);color:var(--jh-text);box-shadow:0 25px 50px rgba(0,0,0,.3);font-size:14px;line-height:1.45}
@media (max-width:767px){.jh-chat-launch{bottom:var(--jh-offset-m)}}
@media (max-width:480px){.jh-chat-panel{right:12px;left:12px;bottom:12px;width:auto;max-width:none}}
.jh-chat-head{display:flex;align-items:center;gap:4px;padding:12px 12px 12px 16px;background:var(--jh-accent);color:var(--jh-on-accent)}
.jh-chat-head p{flex:1;margin:0;font-weight:600}
.jh-chat-icon{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;padding:0;border:0;border-radius:999px;background:transparent;color:inherit;cursor:pointer;text-decoration:none}
.jh-chat-icon:hover{background:rgba(255,255,255,.15)}
.jh-chat-list{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:12px}
.jh-chat-row{display:flex}.jh-chat-row.user{justify-content:flex-end}
.jh-chat-bubble{max-width:85%;margin:0;padding:8px 12px;border-radius:16px;white-space:pre-wrap;overflow-wrap:anywhere;background:var(--jh-bubble);color:var(--jh-text)}
.jh-chat-row.user .jh-chat-bubble{background:var(--jh-accent);color:var(--jh-on-accent)}
.jh-chat-note{margin:0;opacity:.7;font-size:13px}
.jh-chat-error{margin:0;padding:8px 12px;border-radius:8px;background:rgba(220,38,38,.12);color:#dc2626;font-size:13px}
.jh-chat-form{display:flex;align-items:flex-end;gap:8px;padding:12px;border-top:1px solid var(--jh-border)}
.jh-chat-form textarea{flex:1;min-height:40px;max-height:128px;resize:none;padding:8px 12px;border:1px solid var(--jh-border);border-radius:8px;background:transparent;color:inherit;font:inherit}
.jh-chat-send{width:40px;height:40px;border:0;border-radius:8px;background:var(--jh-accent);color:var(--jh-on-accent);cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
.jh-chat-send:disabled{opacity:.5;cursor:default}
.jh-chat-foot{margin:0;padding:0 12px 8px;text-align:center;font-size:11px;opacity:.65}
.jh-chat-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
`;

function useStyle() {
  useEffect(() => {
    if (document.getElementById(STYLE_ID)) return;
    const el = document.createElement("style");
    el.id = STYLE_ID;
    el.textContent = CSS;
    document.head.appendChild(el);
  }, []);
}

// Icon paths from Lucide (ISC license).
const Icon = ({ children, size = 18 }: { children: ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);
const BotIcon = () => (
  <Icon size={20}>
    <path d="M12 8V4H8" /><rect width="16" height="12" x="4" y="8" rx="2" /><path d="M2 14h2" /><path d="M20 14h2" /><path d="M15 13v2" /><path d="M9 13v2" />
  </Icon>
);
const PhoneIcon = () => (
  <Icon size={16}>
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
  </Icon>
);
const WhatsAppIcon = () => (
  <Icon size={16}>
    <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
  </Icon>
);
const RestartIcon = () => (
  <Icon size={16}>
    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" />
  </Icon>
);
const CloseIcon = () => (
  <Icon size={16}>
    <path d="M18 6 6 18" /><path d="m6 6 12 12" />
  </Icon>
);
const SendIcon = () => (
  <Icon size={16}>
    <path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" />
  </Icon>
);

const T = {
  en: {
    launch: "Ask us",
    hello: "Hi! I'm the virtual assistant. I can answer questions or book a visit. How can I help?",
    call: (p: string) => `Call ${p}`,
    whatsapp: "Message us on WhatsApp",
    restart: "Start a new chat",
    close: "Close chat",
    typing: "Typing…",
    input: "Type your message",
    placeholder: "Type your message…",
    send: "Send",
    foot: "AI virtual assistant. For emergencies, call us.",
  },
  es: {
    launch: "Pregúntanos",
    hello: "¡Hola! Soy el asistente virtual. Puedo responder preguntas o agendar una visita. ¿En qué te ayudo?",
    call: (p: string) => `Llamar al ${p}`,
    whatsapp: "Escríbenos por WhatsApp",
    restart: "Empezar una conversación nueva",
    close: "Cerrar el chat",
    typing: "Escribiendo…",
    input: "Escribe tu mensaje",
    placeholder: "Escribe tu mensaje…",
    send: "Enviar",
    foot: "Asistente virtual con IA. Para emergencias, llama.",
  },
} as const;

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

/**
 * The site chat (Hub chatbot module): a floating button that opens a chat with the site's AI assistant, which answers
 * questions and books visits. Self-styled (no CSS framework needed); colors come from `colors`. Shows nothing unless
 * the chatbot module is on for the site. Texts in the panel (Chatbot > Chat) override the built-in ones.
 */
export function HubChat({ client, site: givenSite, lang, colors, phone, whatsapp, offset = 24, mobileOffset, zIndex = 50 }: HubChatProps) {
  const [open, setOpen] = useState(false);
  const site = useChatSite(client, lang, givenSite);
  useStyle();
  if (!site?.modules?.includes("chatbot")) return null;

  const t = T[lang];
  const texts = (site.data?.chatbot ?? {}) as { launcher_label?: HubText; greeting?: HubText };
  const label = hubText(texts.launcher_label, lang) || t.launch;
  const c = { ...DEFAULT_COLORS, ...colors };
  const vars = {
    "--jh-accent": c.accent,
    "--jh-on-accent": c.onAccent,
    "--jh-bg": c.background,
    "--jh-text": c.text,
    "--jh-bubble": c.bubble,
    "--jh-border": c.border,
    "--jh-offset": `${offset}px`,
    "--jh-offset-m": `${mobileOffset ?? offset}px`,
    "--jh-z": zIndex,
  } as CSSProperties;

  return (
    <div style={vars}>
      {open ? (
        <ChatPanel
          client={client}
          lang={lang}
          title={label}
          greeting={hubText(texts.greeting, lang) || t.hello}
          phone={str(site.settings?.phone) ?? phone}
          whatsapp={str(site.settings?.whatsapp) ?? whatsapp}
          onClose={() => setOpen(false)}
        />
      ) : (
        <button type="button" className="jh-chat-launch" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          <BotIcon />
          {label}
        </button>
      )}
    </div>
  );
}

interface PanelProps {
  client: HubClient;
  lang: HubLang;
  title: string;
  greeting: string;
  phone?: string;
  whatsapp?: string;
  onClose: () => void;
}

function ChatPanel({ client, lang, title, greeting, phone, whatsapp, onClose }: PanelProps) {
  const t = T[lang];
  const [conversationId, setConversationId] = useState<string | null>(() => savedChatConversation());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const fallbackPhone = phone ?? "";

  // Redraw a saved conversation once; a gone or foreign one is forgotten.
  useEffect(() => {
    const id = savedChatConversation();
    inputRef.current?.focus();
    if (!id) return;
    client
      .getChat(chatVisitorToken(), id)
      .then(setMessages)
      .catch(() => {
        saveChatConversation(null);
        setConversationId(null);
      });
  }, [client]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, sending, error]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    const text = draft.trim().slice(0, 1000);
    if (!text || sending) return;
    setDraft("");
    setError(null);
    setMessages((m) => [...m, { role: "user", content: text }]);
    setSending(true);
    try {
      const r = await client.sendChat({ visitorToken: chatVisitorToken(), conversationId, message: text, lang });
      setConversationId(r.conversationId);
      saveChatConversation(r.conversationId);
      setMessages((m) => [...m, { role: "assistant", content: r.reply }]);
    } catch (err) {
      setError(chatErrorMessage(err, lang, fallbackPhone || "—"));
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const restart = () => {
    saveChatConversation(null);
    setConversationId(null);
    setMessages([]);
    setError(null);
    inputRef.current?.focus();
  };

  return (
    <div role="dialog" aria-label={title} className="jh-chat-panel">
      <div className="jh-chat-head">
        <p>{title}</p>
        {phone && (
          <a className="jh-chat-icon" href={telLink(phone)} aria-label={t.call(phone)}>
            <PhoneIcon />
          </a>
        )}
        {whatsapp && (
          <a className="jh-chat-icon" href={whatsappLink(whatsapp)} target="_blank" rel="noopener noreferrer" aria-label={t.whatsapp}>
            <WhatsAppIcon />
          </a>
        )}
        {messages.length > 0 && (
          <button type="button" className="jh-chat-icon" onClick={restart} aria-label={t.restart}>
            <RestartIcon />
          </button>
        )}
        <button type="button" className="jh-chat-icon" onClick={onClose} aria-label={t.close}>
          <CloseIcon />
        </button>
      </div>

      <div ref={listRef} className="jh-chat-list" aria-live="polite">
        <Bubble role="assistant" content={greeting} />
        {messages.map((m, i) => (
          <Bubble key={i} {...m} />
        ))}
        {sending && <p className="jh-chat-note">{t.typing}</p>}
        {error && (
          <p role="alert" className="jh-chat-error">
            {error}
          </p>
        )}
      </div>

      <form className="jh-chat-form" onSubmit={send}>
        <label htmlFor="jh-chat-input" className="jh-chat-sr">
          {t.input}
        </label>
        <textarea
          id="jh-chat-input"
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
          rows={1}
          maxLength={1000}
          placeholder={t.placeholder}
        />
        <button type="submit" className="jh-chat-send" disabled={sending || !draft.trim()} aria-label={t.send}>
          <SendIcon />
        </button>
      </form>
      <p className="jh-chat-foot">{t.foot}</p>
    </div>
  );
}

const Bubble = ({ role, content }: ChatMessage) => (
  <div className={`jh-chat-row ${role}`}>
    <p className="jh-chat-bubble">{content}</p>
  </div>
);
