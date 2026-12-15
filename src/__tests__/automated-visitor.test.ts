import { describe, it, expect } from "vitest";
import { isAutomatedVisitor } from "../automatedVisitor";

const HOST = "app.rpgstorytoolkit.com";
describe("isAutomatedVisitor", () => {
  it("flags crawlers and headless browsers", () => {
    expect(isAutomatedVisitor("Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", HOST)).toBe(true);
    expect(isAutomatedVisitor("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/159.0.8154.59 Safari/537.36", "evenstory-abc.vercel.app")).toBe(true);
    expect(isAutomatedVisitor("Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)", HOST)).toBe(true);
    expect(isAutomatedVisitor("Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36 Chrome-Lighthouse", HOST)).toBe(true);
  });
  it("lets real browsers through", () => {
    expect(isAutomatedVisitor("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", HOST)).toBe(false);
    expect(isAutomatedVisitor("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1", HOST)).toBe(false);
    expect(isAutomatedVisitor("Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0", HOST)).toBe(false);
    expect(isAutomatedVisitor("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36", HOST)).toBe(false);
  });
  it("never blocks local test runs", () => {
    expect(isAutomatedVisitor("Mozilla/5.0 HeadlessChrome/159.0 Safari/537.36", "localhost")).toBe(false);
  });
});
