import { describe, expect, it, vi } from "vitest";
import { createHubClient, HubError } from "./client.js";
import { chatErrorMessage, chatVisitorToken, newChatToken, saveChatConversation, savedChatConversation, telLink, whatsappLink } from "./chat.js";

describe("chat helpers", () => {
  it("makes and keeps a 64-character visitor token", () => {
    expect(newChatToken()).toMatch(/^[a-f0-9]{64}$/);
    const t = chatVisitorToken();
    expect(chatVisitorToken()).toBe(t);
    expect(localStorage.getItem("judah-chat-token")).toBe(t);
  });

  it("saves and forgets the open conversation", () => {
    saveChatConversation("c1");
    expect(savedChatConversation()).toBe("c1");
    saveChatConversation(null);
    expect(savedChatConversation()).toBeNull();
  });

  it("always offers the phone when the chat cannot answer", () => {
    for (const code of ["chat_busy", "too_many_requests", "conversation_full", "network"]) {
      expect(chatErrorMessage(new HubError(code), "en", "(762) 259-9794")).toContain("(762) 259-9794");
      expect(chatErrorMessage(code, "es", "(762) 259-9794")).toContain("(762) 259-9794");
    }
  });

  it("builds call and WhatsApp links", () => {
    expect(telLink("+1 (762) 259-9794")).toBe("tel:+17622599794");
    expect(whatsappLink("+1 (762) 259-9794")).toBe("https://wa.me/17622599794");
  });
});

describe("client chat calls", () => {
  it("sends a message with the site key and returns the reply", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ conversationId: "c1", reply: "Hi", booked: false })));
    const hub = createHubClient({ siteKey: "k1", url: "https://hub.test", fetch });
    const r = await hub.sendChat({ visitorToken: "a".repeat(64), conversationId: null, message: "Hello", lang: "en" });
    expect(r).toEqual({ conversationId: "c1", reply: "Hi", booked: false });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://hub.test/api/chat");
    expect(JSON.parse(init.body as string)).toMatchObject({ siteKey: "k1", message: "Hello", lang: "en" });
    expect(JSON.parse(init.body as string)).not.toHaveProperty("conversationId");
  });

  it("throws the Hub's error code", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ error: "chat_busy" }), { status: 429 }));
    const hub = createHubClient({ siteKey: "k1", url: "https://hub.test", fetch });
    await expect(hub.sendChat({ visitorToken: "a".repeat(64), message: "x", lang: "es" })).rejects.toMatchObject({ code: "chat_busy" });
  });

  it("reads a conversation's messages", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ messages: [{ role: "user", content: "a" }, { role: "assistant", content: "b" }] })));
    const hub = createHubClient({ siteKey: "k1", url: "https://hub.test", fetch });
    expect(await hub.getChat("t".repeat(64), "c1")).toHaveLength(2);
    expect(String((fetch.mock.calls[0] as unknown as [string])[0])).toContain("conversationId=c1");
  });
});
