import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HubTags, resetTurnstileForTest, Turnstile } from "./react.js";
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

    const a = document.createElement("a");
    a.href = "tel:+14707074286";
    el.appendChild(a);
    a.addEventListener("click", (e) => e.preventDefault());
    a.click();
    expect(events()).toContain("click_to_call");
  });
});
