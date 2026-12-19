import { describe, expect, it } from "vitest";
import { networkKey, networkOf } from "@/lib/internal-networks";

describe("don't count our WiFi (owner, 19 Dec 2026)", () => {
  it("IPv4 is the address; IPv6 is its /64, so a home line's rotating addresses match", () => {
    expect(networkOf("49.207.10.20")).toBe("49.207.10.20");
    expect(networkOf("::ffff:49.207.10.20")).toBe("49.207.10.20");
    expect(networkOf("2401:4900:1c2a:5d10:a1b2:c3d4:e5f6:7788")).toBe("2401:4900:1c2a:5d10::/64");
    expect(networkKey("2401:4900:1c2a:5d10::1")).toBe(networkKey("2401:4900:1c2a:5d10:ffff:1:2:3"));
    expect(networkKey("2401:4900:1c2a:5d11::1")).not.toBe(networkKey("2401:4900:1c2a:5d10::1"));
  });
  it("nothing usable gives no key, and the key never contains the address", () => {
    expect(networkKey("local")).toBeNull();
    expect(networkKey("")).toBeNull();
    expect(networkKey("not-an-ip")).toBeNull();
    expect(networkKey("49.207.10.20")).toMatch(/^[0-9a-f]{32}$/);
  });
});
