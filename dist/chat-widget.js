import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { hubText } from "./client.js";
import { chatErrorMessage, chatVisitorToken, saveChatConversation, savedChatConversation, telLink, whatsappLink } from "./chat.js";
// One request per client and language for the whole page, shared by every HubChat.
const siteCache = new WeakMap();
function loadSite(client, lang) {
    let byLang = siteCache.get(client);
    if (!byLang)
        siteCache.set(client, (byLang = new Map()));
    const cached = byLang.get(lang);
    if (cached)
        return cached;
    const map = byLang;
    const p = client.getSite(lang).catch(() => {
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
export function useHubChatOn(client, lang) {
    return !!useChatSite(client, lang, undefined)?.modules?.includes("chatbot");
}
/** The given site, or the one HubChat loads itself when none is given. */
function useChatSite(client, lang, given) {
    const [loaded, setLoaded] = useState();
    const needed = given === undefined;
    useEffect(() => {
        if (!needed)
            return;
        let live = true;
        loadSite(client, lang).then((s) => live && setLoaded(s));
        return () => {
            live = false;
        };
    }, [client, lang, needed]);
    return needed ? loaded : given;
}
const DEFAULT_COLORS = {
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
        if (document.getElementById(STYLE_ID))
            return;
        const el = document.createElement("style");
        el.id = STYLE_ID;
        el.textContent = CSS;
        document.head.appendChild(el);
    }, []);
}
// Icon paths from Lucide (ISC license).
const Icon = ({ children, size = 18 }) => (_jsx("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: children }));
const BotIcon = () => (_jsxs(Icon, { size: 20, children: [_jsx("path", { d: "M12 8V4H8" }), _jsx("rect", { width: "16", height: "12", x: "4", y: "8", rx: "2" }), _jsx("path", { d: "M2 14h2" }), _jsx("path", { d: "M20 14h2" }), _jsx("path", { d: "M15 13v2" }), _jsx("path", { d: "M9 13v2" })] }));
const PhoneIcon = () => (_jsx(Icon, { size: 16, children: _jsx("path", { d: "M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" }) }));
const WhatsAppIcon = () => (_jsx(Icon, { size: 16, children: _jsx("path", { d: "M7.9 20A9 9 0 1 0 4 16.1L2 22Z" }) }));
const RestartIcon = () => (_jsxs(Icon, { size: 16, children: [_jsx("path", { d: "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" }), _jsx("path", { d: "M3 3v5h5" })] }));
const CloseIcon = () => (_jsxs(Icon, { size: 16, children: [_jsx("path", { d: "M18 6 6 18" }), _jsx("path", { d: "m6 6 12 12" })] }));
const SendIcon = () => (_jsxs(Icon, { size: 16, children: [_jsx("path", { d: "m22 2-7 20-4-9-9-4Z" }), _jsx("path", { d: "M22 2 11 13" })] }));
const T = {
    en: {
        launch: "Ask us",
        hello: "Hi! I'm the virtual assistant. I can answer questions or book a visit. How can I help?",
        call: (p) => `Call ${p}`,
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
        call: (p) => `Llamar al ${p}`,
        whatsapp: "Escríbenos por WhatsApp",
        restart: "Empezar una conversación nueva",
        close: "Cerrar el chat",
        typing: "Escribiendo…",
        input: "Escribe tu mensaje",
        placeholder: "Escribe tu mensaje…",
        send: "Enviar",
        foot: "Asistente virtual con IA. Para emergencias, llama.",
    },
};
const str = (v) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
/**
 * The site chat (Hub chatbot module): a floating button that opens a chat with the site's AI assistant, which answers
 * questions and books visits. Self-styled (no CSS framework needed); colors come from `colors`. Shows nothing unless
 * the chatbot module is on for the site. Texts in the panel (Chatbot > Chat) override the built-in ones.
 */
export function HubChat({ client, site: givenSite, lang, colors, phone, whatsapp, offset = 24, mobileOffset, zIndex = 50 }) {
    const [open, setOpen] = useState(false);
    const site = useChatSite(client, lang, givenSite);
    useStyle();
    if (!site?.modules?.includes("chatbot"))
        return null;
    const t = T[lang];
    const texts = (site.data?.chatbot ?? {});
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
    };
    return (_jsx("div", { style: vars, children: open ? (_jsx(ChatPanel, { client: client, lang: lang, title: label, greeting: hubText(texts.greeting, lang) || t.hello, phone: str(site.settings?.phone) ?? phone, whatsapp: str(site.settings?.whatsapp) ?? whatsapp, onClose: () => setOpen(false) })) : (_jsxs("button", { type: "button", className: "jh-chat-launch", "aria-haspopup": "dialog", onClick: () => setOpen(true), children: [_jsx(BotIcon, {}), label] })) }));
}
function ChatPanel({ client, lang, title, greeting, phone, whatsapp, onClose }) {
    const t = T[lang];
    const [conversationId, setConversationId] = useState(() => savedChatConversation());
    const [messages, setMessages] = useState([]);
    const [draft, setDraft] = useState("");
    const [sending, setSending] = useState(false);
    const [error, setError] = useState(null);
    const inputRef = useRef(null);
    const listRef = useRef(null);
    const fallbackPhone = phone ?? "";
    // Redraw a saved conversation once; a gone or foreign one is forgotten.
    useEffect(() => {
        const id = savedChatConversation();
        inputRef.current?.focus();
        if (!id)
            return;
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
        if (el)
            el.scrollTop = el.scrollHeight;
    }, [messages, sending, error]);
    useEffect(() => {
        const onKey = (e) => {
            if (e.key === "Escape")
                onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);
    const send = async (e) => {
        e?.preventDefault();
        const text = draft.trim().slice(0, 1000);
        if (!text || sending)
            return;
        setDraft("");
        setError(null);
        setMessages((m) => [...m, { role: "user", content: text }]);
        setSending(true);
        try {
            const r = await client.sendChat({ visitorToken: chatVisitorToken(), conversationId, message: text, lang });
            setConversationId(r.conversationId);
            saveChatConversation(r.conversationId);
            setMessages((m) => [...m, { role: "assistant", content: r.reply }]);
        }
        catch (err) {
            setError(chatErrorMessage(err, lang, fallbackPhone || "—"));
        }
        finally {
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
    return (_jsxs("div", { role: "dialog", "aria-label": title, className: "jh-chat-panel", children: [_jsxs("div", { className: "jh-chat-head", children: [_jsx("p", { children: title }), phone && (_jsx("a", { className: "jh-chat-icon", href: telLink(phone), "aria-label": t.call(phone), children: _jsx(PhoneIcon, {}) })), whatsapp && (_jsx("a", { className: "jh-chat-icon", href: whatsappLink(whatsapp), target: "_blank", rel: "noopener noreferrer", "aria-label": t.whatsapp, children: _jsx(WhatsAppIcon, {}) })), messages.length > 0 && (_jsx("button", { type: "button", className: "jh-chat-icon", onClick: restart, "aria-label": t.restart, children: _jsx(RestartIcon, {}) })), _jsx("button", { type: "button", className: "jh-chat-icon", onClick: onClose, "aria-label": t.close, children: _jsx(CloseIcon, {}) })] }), _jsxs("div", { ref: listRef, className: "jh-chat-list", "aria-live": "polite", children: [_jsx(Bubble, { role: "assistant", content: greeting }), messages.map((m, i) => (_jsx(Bubble, { ...m }, i))), sending && _jsx("p", { className: "jh-chat-note", children: t.typing }), error && (_jsx("p", { role: "alert", className: "jh-chat-error", children: error }))] }), _jsxs("form", { className: "jh-chat-form", onSubmit: send, children: [_jsx("label", { htmlFor: "jh-chat-input", className: "jh-chat-sr", children: t.input }), _jsx("textarea", { id: "jh-chat-input", ref: inputRef, value: draft, onChange: (e) => setDraft(e.target.value), onKeyDown: (e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                void send();
                            }
                        }, rows: 1, maxLength: 1000, placeholder: t.placeholder }), _jsx("button", { type: "submit", className: "jh-chat-send", disabled: sending || !draft.trim(), "aria-label": t.send, children: _jsx(SendIcon, {}) })] }), _jsx("p", { className: "jh-chat-foot", children: t.foot })] }));
}
const Bubble = ({ role, content }) => (_jsx("div", { className: `jh-chat-row ${role}`, children: _jsx("p", { className: "jh-chat-bubble", children: content }) }));
