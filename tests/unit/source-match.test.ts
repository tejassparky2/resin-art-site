import { describe, expect, it } from "vitest";
import { deviceSignature, hintKey, networkPart } from "@/lib/source-match";

const CHROME_ANDROID = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36";
const WHATSAPP_ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36 WhatsApp/2.24.21";
const SAFARI_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const CHROME_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/129.0 Mobile/15E148 Safari/604.1";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36";

describe("same phone, different app", () => {
  it("gives Chrome and WhatsApp's browser on one Android phone the same device type", () => {
    expect(deviceSignature(CHROME_ANDROID)).toBe("android");
    expect(deviceSignature(WHATSAPP_ANDROID)).toBe("android");
  });

  it("gives Safari and Chrome on one iPhone the same device type (with the iOS version)", () => {
    expect(deviceSignature(SAFARI_IOS)).toBe("ios-18_1");
    expect(deviceSignature(CHROME_IOS)).toBe("ios-18_1");
  });

  it("uses the IPv6 /64 block (per phone on Indian mobile networks) and full IPv4", () => {
    expect(networkPart("2401:4900:1c2a:5b10:a1b2:c3d4:e5f6:7788")).toEqual({ part: "2401:4900:1c2a:5b10", v6: true });
    expect(networkPart("2401:4900:1c2a:5b10::1")).toEqual({ part: "2401:4900:1c2a:5b10", v6: true });
    expect(networkPart("2401:4900:0:5b10::1")?.part).toBe("2401:4900:0:5b10");
    expect(networkPart("49.205.12.7")).toEqual({ part: "49.205.12.7", v6: false });
    expect(networkPart("local")).toBeNull();
  });

  it("matches the same phone across apps but not a different device or connection", () => {
    const a = hintKey("2401:4900:1c2a:5b10::1", CHROME_ANDROID);
    const b = hintKey("2401:4900:1c2a:5b10:ffff::2", WHATSAPP_ANDROID);
    expect(a?.key).toBe(b?.key);
    expect(hintKey("2401:4900:1c2a:5b10::1", WINDOWS)?.key).not.toBe(a?.key);
    expect(hintKey("2401:4900:1c2a:9999::1", CHROME_ANDROID)?.key).not.toBe(a?.key);
    expect(a?.key).not.toContain("2401"); // hashed, never the address itself
  });
});
