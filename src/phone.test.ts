import { describe, expect, it } from "vitest";
import { PHONE_COUNTRIES, toE164 } from "./phone.js";

describe("toE164", () => {
  it("formats US numbers by default", () => {
    expect(toE164("(470) 707-4286")).toBe("+14707074286");
    expect(toE164(" 470.707.4286 ", "US")).toBe("+14707074286");
  });
  it("formats Colombian mobiles", () => {
    expect(toE164("300 123 4567", "CO")).toBe("+573001234567");
  });
  it("keeps a number typed with its own country code", () => {
    expect(toE164("+57 300 123 4567", "US")).toBe("+573001234567");
  });
  it("rejects what is not a valid number", () => {
    expect(toE164("123")).toBeNull();
    expect(toE164("")).toBeNull();
    expect(toE164("hello")).toBeNull();
  });
  it("offers US and Colombia with names in both languages", () => {
    expect(PHONE_COUNTRIES.map((c) => c.code)).toEqual(["US", "CO"]);
    for (const c of PHONE_COUNTRIES) expect(c.name.es && c.name.en).toBeTruthy();
  });
});
