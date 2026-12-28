import { beforeEach, describe, expect, it, vi } from "vitest";
import { captureAd, currentAd, resetAdForTest } from "./attribution.js";
import { createHubClient } from "./client.js";

const visit = (path: string) => window.history.replaceState(null, "", path);
const NOW = new Date("2026-12-28T12:00:00Z");

beforeEach(() => {
  resetAdForTest();
  visit("/");
});

describe("ad attribution", () => {
  it("keeps the ad of the landing page after moving on", () => {
    visit("/heaters?gclid=G1&utm_id=101&utm_source=google&utm_medium=cpc&other=x");
    captureAd(NOW);
    visit("/contact");
    captureAd(NOW);
    expect(currentAd(NOW)).toEqual({ landing: "/heaters", at: NOW.toISOString(), gclid: "G1", utm_id: "101", utm_source: "google", utm_medium: "cpc" });
  });

  it("does not take posts, emails or a bare fbclid for an ad", () => {
    for (const q of ["?fbclid=1", "?utm_source=newsletter&utm_medium=email", "?utm_source=facebook&utm_medium=social&fbclid=1"]) {
      visit(`/${q}`);
      captureAd(NOW);
    }
    expect(currentAd(NOW)).toBeUndefined();
  });

  it("the last ad wins, and lasts 30 days", () => {
    visit("/?gclid=G1");
    captureAd(NOW);
    visit("/?utm_medium=paid&utm_source=fb&utm_id=7");
    captureAd(NOW);
    expect(currentAd(new Date("2027-01-26T12:00:00Z"))?.utm_id).toBe("7");
    expect(currentAd(new Date("2027-01-28T12:00:00Z"))).toBeUndefined();
  });

  it("survives damaged storage", () => {
    window.localStorage.setItem("judah-ad", "{oops");
    expect(currentAd(NOW)).toBeUndefined();
    window.localStorage.setItem("judah-ad", '"text"');
    expect(currentAd(NOW)).toBeUndefined();
  });

  it("travels with leads and chat messages, and is left out when there is none", async () => {
    const bodies: Record<string, unknown>[] = [];
    const fetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return new Response("{}", { status: 200 });
    }) as unknown as typeof globalThis.fetch;
    await createHubClient({ siteKey: "k", fetch }).submitLead({ firstName: "Ana" });
    visit("/?gclid=G1&utm_id=101");
    const hub = createHubClient({ siteKey: "k", fetch });
    visit("/contact");
    await hub.submitLead({ firstName: "Ana" });
    await hub.sendChat({ visitorToken: "t", message: "hi", lang: "en" });
    expect(bodies[0]).not.toHaveProperty("attribution");
    expect(bodies[1].attribution).toMatchObject({ gclid: "G1", utm_id: "101", landing: "/" });
    expect(bodies[2].attribution).toMatchObject({ gclid: "G1" });
  });
});
