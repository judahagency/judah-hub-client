import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHubClient, DEFAULT_HUB_URL, HubError, hubText, leadErrorMessage, translationSlugs } from "./client.js";
import { loadTag, resetTagsForTest } from "./tags.js";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function setup(responses: Array<Response | Error>) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    const r = responses.shift();
    if (!r) throw new Error("no more responses");
    if (r instanceof Error) throw r;
    return r;
  }) as unknown as typeof globalThis.fetch;
  const hub = createHubClient({ siteKey: "abc123", url: "https://hub.test/", fetch });
  return { hub, calls };
}

beforeEach(() => {
  resetTagsForTest();
  window.dataLayer = [];
  document.head.innerHTML = "";
});

describe("createHubClient", () => {
  it("needs a site key and trims the URL", () => {
    expect(() => createHubClient({ siteKey: " " })).toThrow();
    expect(createHubClient({ siteKey: "k" }).url).toBe(DEFAULT_HUB_URL);
    expect(createHubClient({ siteKey: "k", url: "https://x.test//" }).url).toBe("https://x.test");
  });
});

describe("submitLead", () => {
  it("posts the lead with site key, source and page, and drops an empty captcha token", async () => {
    const { hub, calls } = setup([json(201, { ok: true })]);
    await hub.submitLead({ form: "contact", firstName: "Ana", lastName: "López", phone: "+14707074286", turnstileToken: "" });
    expect(calls[0].url).toBe("https://hub.test/api/leads");
    expect(calls[0].init?.method).toBe("POST");
    const body = JSON.parse(String(calls[0].init?.body));
    expect(body).toMatchObject({ siteKey: "abc123", source: "form", form: "contact", firstName: "Ana", page: "/" });
    expect("turnstileToken" in body).toBe(false);
  });

  it("retries once on a network error", async () => {
    const { hub, calls } = setup([new TypeError("Failed to fetch"), json(201, {})]);
    await hub.submitLead({ firstName: "A", lastName: "B", email: "a@b.co" });
    expect(calls).toHaveLength(2);
  });

  it("gives up after the retry with a network HubError", async () => {
    const { hub } = setup([new TypeError("x"), new TypeError("x")]);
    await expect(hub.submitLead({ email: "a@b.co" })).rejects.toMatchObject({ code: "network" });
  });

  it("does not retry a timeout, where the Hub may already have the lead", async () => {
    const err = Object.assign(new Error("t"), { name: "TimeoutError" });
    const { hub, calls } = setup([err]);
    await expect(hub.submitLead({ email: "a@b.co" })).rejects.toMatchObject({ code: "timeout" });
    expect(calls).toHaveLength(1);
  });

  it("throws the Hub's error code", async () => {
    const { hub } = setup([json(400, { error: "invalid_phone" })]);
    const err = await hub.submitLead({ phone: "1" }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HubError);
    expect(err).toMatchObject({ code: "invalid_phone", status: 400 });
  });

  it("falls back to http_<status> when the body has no error", async () => {
    const { hub } = setup([new Response("oops", { status: 502 })]);
    await expect(hub.submitLead({ email: "a@b.co" })).rejects.toMatchObject({ code: "http_502" });
  });

  it("tracks generate_lead without the visitor's details, and not for newsletters", async () => {
    loadTag({ kind: "gtm", id: "GTM-AB12CD" });
    const { hub } = setup([json(201, {}), json(201, {})]);
    await hub.submitLead({ form: "estimate", service: "", language: "es", firstName: "Ana", lastName: "L", email: "a@b.co" });
    await hub.submitLead({ source: "newsletter", email: "a@b.co" });
    const leads = (window.dataLayer ?? []).filter((e) => (e as { event?: string }).event === "generate_lead");
    expect(leads).toEqual([{ event: "generate_lead", form: "estimate", service: undefined, language: "es" }]);
  });
});

describe("reading", () => {
  it("getSite fills in defaults and passes lang", async () => {
    const { hub, calls } = setup([json(200, { settings: { gtm_id: "GTM-AB12CD" } })]);
    const site = await hub.getSite("en");
    expect(calls[0].url).toBe("https://hub.test/api/site?siteKey=abc123&lang=en");
    expect(site).toMatchObject({ settings: { gtm_id: "GTM-AB12CD" }, modules: [], data: {} });
  });

  it("getSettings returns only the settings", async () => {
    const { hub, calls } = setup([json(200, { settings: { turnstile_site_key: "0x1" }, data: {} })]);
    expect(await hub.getSettings()).toEqual({ turnstile_site_key: "0x1" });
    expect(calls[0].url).toBe("https://hub.test/api/site?siteKey=abc123");
  });

  it("getPosts returns [] when the blog is off and throws on other errors", async () => {
    const { hub } = setup([json(200, { posts: [{ id: "1" }] }), json(404, { error: "module_off" }), json(401, { error: "unknown_site" })]);
    expect(await hub.getPosts("es")).toHaveLength(1);
    expect(await hub.getPosts("es")).toEqual([]);
    await expect(hub.getPosts()).rejects.toMatchObject({ code: "unknown_site" });
  });

  it("getPost returns null for a missing slug and encodes it", async () => {
    const { hub, calls } = setup([json(404, { error: "not_found" }), json(200, { post: { slug: "a b" } })]);
    expect(await hub.getPost("nope")).toBeNull();
    expect((await hub.getPost("a b", "en"))?.slug).toBe("a b");
    expect(calls[1].url).toBe("https://hub.test/api/posts?siteKey=abc123&lang=en&slug=a+b");
  });
});

describe("getItem", () => {
  it("reads one module item and returns null when it is not there", async () => {
    const { hub, calls } = setup([json(200, { item: { slug: "marietta" } }), json(404, { error: "module_off" })]);
    expect(await hub.getItem<{ slug: string }>("service_areas", "marietta", "en")).toEqual({ slug: "marietta" });
    expect(calls[0].url).toBe("https://hub.test/api/m/service_areas?siteKey=abc123&slug=marietta&lang=en");
    expect(await hub.getItem("services", "x")).toBeNull();
  });
});

describe("helpers", () => {
  it("leadErrorMessage speaks both languages and has a fallback", () => {
    expect(leadErrorMessage(new HubError("invalid_phone"), "es")).toMatch(/teléfono/);
    expect(leadErrorMessage(new HubError("toString"), "es")).toMatch(/No se pudo/);
    expect(leadErrorMessage(new HubError("invalid_phone"), "en")).toMatch(/phone/);
    expect(leadErrorMessage(new Error("x"), "en")).toMatch(/could not be sent/);
  });

  it("hubText falls back to the other language", () => {
    expect(hubText({ es: "Hola" }, "en")).toBe("Hola");
    expect(hubText("Hi", "es")).toBe("Hi");
    expect(hubText(null, "es")).toBeUndefined();
  });

  it("translationSlugs maps each language to its slug", () => {
    expect(
      translationSlugs({ id: "1", lang: "es", slug: "hola", title: "", translations: [{ lang: "en", slug: "hello" }] }),
    ).toEqual({ es: "hola", en: "hello" });
    expect(translationSlugs(null)).toEqual({});
  });
});
