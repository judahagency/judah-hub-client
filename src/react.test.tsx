import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HubError } from "./client.js";
import { HubTags, resetTurnstileForTest, Turnstile, useLeadContact, type LeadContact } from "./react.js";
import { resetTagsForTest } from "./tags.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let el: HTMLDivElement;

beforeEach(() => {
  resetTagsForTest();
  resetTurnstileForTest();
  window.dataLayer = [];
  delete window.turnstile;
  document.head.innerHTML = "";
  el = document.createElement("div");
  document.body.appendChild(el);
  root = createRoot(el);
});

afterEach(() => {
  act(() => root.unmount());
  el.remove();
  vi.useRealTimers();
});

describe("Turnstile", () => {
  it("renders the widget with the site key and language and passes tokens up", async () => {
    let opts: Record<string, unknown> = {};
    const remove = vi.fn();
    window.turnstile = { render: (_el, o) => ((opts = o), "w1"), remove };
    const onToken = vi.fn();
    await act(async () => root.render(<Turnstile siteKey="0xKEY" lang="es" onToken={onToken} />));
    expect(opts).toMatchObject({ sitekey: "0xKEY", language: "es" });
    (opts.callback as (t: string) => void)("tok");
    (opts["expired-callback"] as () => void)();
    expect(onToken.mock.calls).toEqual([["tok"], [null]]);
    act(() => root.unmount());
    expect(remove).toHaveBeenCalledWith("w1");
    root = createRoot(el);
  });

  it("passes the size and reports a failed check", async () => {
    let opts: Record<string, unknown> = {};
    window.turnstile = { render: (_el, o) => ((opts = o), "w2"), remove: () => {} };
    const onToken = vi.fn();
    const onError = vi.fn();
    await act(async () => root.render(<Turnstile siteKey="k" lang="en" size="flexible" onToken={onToken} onError={onError} />));
    expect(opts.size).toBe("flexible");
    (opts["error-callback"] as () => void)();
    expect(onToken).toHaveBeenCalledWith(null);
    expect(onError).toHaveBeenCalledOnce();
  });

  it("adds Cloudflare's script once when it is not loaded yet", async () => {
    await act(async () => root.render(<><Turnstile siteKey="k" lang="en" onToken={() => {}} /><Turnstile siteKey="k" lang="en" onToken={() => {}} /></>));
    const scripts = document.head.querySelectorAll("script[src*='challenges.cloudflare.com']");
    expect(scripts).toHaveLength(1);
  });
});

describe("HubTags", () => {
  it("loads nothing without settings", async () => {
    await act(async () => root.render(<HubTags settings={undefined} lang="es" route="/" />));
    expect(document.head.querySelectorAll("script")).toHaveLength(0);
  });

  it("loads GTM, sends a page view per route and tracks contact clicks", async () => {
    vi.useFakeTimers();
    const settings = { gtm_id: "GTM-AB12CD" };
    await act(async () => root.render(<HubTags settings={settings} lang="es" route="/" />));
    expect(document.head.querySelector("script")?.src).toContain("GTM-AB12CD");
    act(() => vi.advanceTimersByTime(300));
    await act(async () => root.render(<HubTags settings={settings} lang="es" route="/contacto" />));
    act(() => vi.advanceTimersByTime(300));
    const events = () => (window.dataLayer ?? []).map((e) => (e as { event?: string }).event);
    expect(events().filter((e) => e === "page_view")).toHaveLength(2);

    const views = (window.dataLayer ?? []).filter((e) => (e as { event?: string }).event === "page_view");
    expect(views.map((v) => (v as { language?: string }).language)).toEqual(["es", "es"]);

    const a = document.createElement("a");
    a.href = "tel:+14707074286";
    el.appendChild(a);
    a.addEventListener("click", (e) => e.preventDefault());
    a.click();
    expect(events()).toContain("click_to_call");
  });
});

describe("useLeadContact", () => {
  let c: LeadContact;
  function Probe({ lang, siteKey }: { lang: "es" | "en"; siteKey?: string | null }) {
    c = useLeadContact(lang, siteKey);
    return null;
  }

  it("asks for first and last name, then email or phone", async () => {
    await act(async () => root.render(<Probe lang="es" />));
    expect(c.build()).toEqual({ error: "Escribe tu nombre y tu apellido." });
    act(() => {
      c.set("firstName", " Ana ");
      c.set("lastName", "López");
    });
    expect(c.build()).toEqual({ error: "Déjanos tu correo o teléfono para poder responderte." });
  });

  it("sends the phone in E.164 and rejects an invalid one", async () => {
    await act(async () => root.render(<Probe lang="en" />));
    act(() => {
      c.set("firstName", "Ana");
      c.set("lastName", "López");
      c.set("phone", "123");
    });
    expect(c.build()).toEqual({ error: "Please check the phone number." });
    act(() => {
      c.set("phoneCountry", "CO");
      c.set("phone", "300 123 4567");
    });
    expect(c.build()).toEqual({
      payload: { firstName: "Ana", lastName: "López", email: undefined, phone: "+573001234567", phoneCountry: "CO", website: "", turnstileToken: undefined },
    });
  });

  it("needs the captcha only when the Hub has a site key, and a new one after each send", async () => {
    await act(async () => root.render(<Probe lang="en" siteKey="0xKEY" />));
    act(() => {
      c.set("firstName", "A");
      c.set("lastName", "B");
      c.set("email", "a@b.co");
    });
    expect(c.build()).toEqual({ error: "Please confirm you're not a robot." });
    act(() => c.setToken("tok"));
    expect(c.build()).toMatchObject({ payload: { turnstileToken: "tok" } });
    const round = c.captchaRound;
    act(() => c.resetCaptcha());
    expect(c.captchaRound).toBe(round + 1);
    expect(c.build()).toMatchObject({ error: expect.any(String) });
  });

  it("maps Hub errors to messages and leaves unknown ones to the form", async () => {
    await act(async () => root.render(<Probe lang="es" />));
    expect(c.errorMessage(new HubError("too_many_requests"))).toMatch(/minutos/);
    expect(c.errorMessage(new HubError("http_500"))).toBeNull();
    expect(c.errorMessage(new Error("x"))).toBeNull();
  });
});

describe("HubTags with a language function", () => {
  it("reads the language when the page view is sent", async () => {
    vi.useFakeTimers();
    let lang = "es";
    await act(async () => root.render(<HubTags settings={{ gtm_id: "GTM-AB12CD" }} lang={() => lang} route="/" />));
    lang = "en"; // the new page sets its language after the route changed
    act(() => vi.advanceTimersByTime(300));
    const views = (window.dataLayer ?? []).filter((e) => (e as { event?: string }).event === "page_view");
    expect(views).toHaveLength(1);
    expect((views[0] as { language?: string }).language).toBe("en");
  });
});
