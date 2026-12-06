import { beforeEach, describe, expect, it } from "vitest";
import { contactClickEvent, loadTag, pickTag, resetTagsForTest, track } from "./tags.js";

describe("pickTag", () => {
  it("prefers GTM over GA4 so nothing is counted twice", () => {
    expect(pickTag({ gtm_id: "GTM-AB12CD", ga4_id: "G-XYZ1234" })).toEqual({ kind: "gtm", id: "GTM-AB12CD" });
    expect(pickTag({ ga4_id: " g-xyz1234 " })).toEqual({ kind: "ga4", id: "G-XYZ1234" });
  });
  it("ignores ids that do not match the pattern", () => {
    expect(pickTag({ gtm_id: "GTM-1'><script>" })).toBeNull();
    expect(pickTag({})).toBeNull();
  });
});

describe("contactClickEvent", () => {
  it("knows phone, email and WhatsApp links", () => {
    expect(contactClickEvent("tel:+14705550100")?.event).toBe("click_to_call");
    expect(contactClickEvent("mailto:info@example.com?subject=Hi")).toEqual({ event: "email_click", link_url: "mailto:info@example.com" });
    expect(contactClickEvent("https://wa.me/14705550100?text=hola")?.event).toBe("whatsapp_click");
    expect(contactClickEvent("https://example.com")).toBeNull();
  });
});

describe("loadTag + track", () => {
  beforeEach(() => {
    resetTagsForTest();
    window.dataLayer = [];
    document.head.innerHTML = "";
  });
  it("does nothing before a tag loads", () => {
    track({ event: "generate_lead" });
    expect(window.dataLayer).toEqual([]);
  });
  it("loads GTM once and pushes events to the dataLayer", () => {
    loadTag({ kind: "gtm", id: "GTM-AB12CD" });
    loadTag({ kind: "gtm", id: "GTM-OTHER1" });
    const scripts = document.head.querySelectorAll("script");
    expect(scripts).toHaveLength(1);
    expect(scripts[0].src).toBe("https://www.googletagmanager.com/gtm.js?id=GTM-AB12CD");
    track({ event: "generate_lead", form: "contact" });
    expect(window.dataLayer?.[window.dataLayer.length - 1]).toEqual({ event: "generate_lead", form: "contact" });
  });
});
