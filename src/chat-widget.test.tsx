import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHubClient } from "./client.js";
import { HubChat, useHubChatOn } from "./react.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let el: HTMLDivElement;

beforeEach(() => {
  localStorage.clear();
  el = document.createElement("div");
  document.body.appendChild(el);
  root = createRoot(el);
});

afterEach(() => {
  act(() => root.unmount());
  el.remove();
});

const site = { modules: ["chatbot"], settings: { phone: "(762) 259-9794", whatsapp: "+1 762 259 9794" }, data: { chatbot: { launcher_label: "Ask Timothy" } } };

describe("HubChat", () => {
  it("shows nothing when the chatbot module is off", async () => {
    const hub = createHubClient({ siteKey: "k1", fetch: vi.fn() });
    await act(async () => root.render(<HubChat client={hub} site={{ modules: ["blog"] }} lang="en" />));
    expect(el.querySelector("button")).toBeNull();
  });

  it("opens, sends a message and shows the reply, with call and WhatsApp buttons", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ conversationId: "c1", reply: "We have Monday open.", booked: false })));
    const hub = createHubClient({ siteKey: "k1", url: "https://hub.test", fetch });
    await act(async () => root.render(<HubChat client={hub} site={site} lang="en" colors={{ accent: "#facc15" }} />));
    const launch = el.querySelector("button")!;
    expect(launch.textContent).toBe("Ask Timothy");
    await act(async () => launch.click());
    expect(el.querySelector('[role="dialog"]')).not.toBeNull();
    expect(el.querySelector('a[href="tel:7622599794"]')).not.toBeNull();
    expect(el.querySelector('a[href="https://wa.me/17622599794"]')).not.toBeNull();

    const input = el.querySelector("textarea")!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
      setter.call(input, "Can you come Monday?");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => el.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(el.textContent).toContain("Can you come Monday?");
    expect(el.textContent).toContain("We have Monday open.");
    expect(localStorage.getItem("judah-chat-conversation")).toBe("c1");
  });

  it("loads the site itself when none is given", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(site)));
    const hub = createHubClient({ siteKey: "k1", url: "https://hub.test", fetch });
    await act(async () => root.render(<HubChat client={hub} lang="en" />));
    await act(async () => undefined);
    expect(el.querySelector("button")!.textContent).toBe("Ask Timothy");
    expect(String((fetch.mock.calls[0] as unknown as [string])[0])).toContain("/api/site?siteKey=k1&lang=en");
  });

  it("tells a site's WhatsApp button whether the chat is on", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(site)));
    const hub = createHubClient({ siteKey: "k2", url: "https://hub.test", fetch });
    const Probe = () => <span>{useHubChatOn(hub, "es") ? "on" : "off"}</span>;
    await act(async () => root.render(<Probe />));
    await act(async () => undefined);
    expect(el.textContent).toBe("on");
  });

  it("shows the phone when the Hub can't answer", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ error: "chat_busy" }), { status: 429 }));
    const hub = createHubClient({ siteKey: "k1", url: "https://hub.test", fetch });
    await act(async () => root.render(<HubChat client={hub} site={site} lang="es" />));
    await act(async () => el.querySelector("button")!.click());
    const input = el.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(input, "Hola");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => el.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(el.querySelector('[role="alert"]')!.textContent).toContain("(762) 259-9794");
  });
});
