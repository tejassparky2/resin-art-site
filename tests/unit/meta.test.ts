import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildMetaPayload, metaRequestContext, purchaseEventId, studioLeadEvent } from "@/lib/meta";
import { studioLeadEventId } from "@/lib/meta-ids";

const sha = (v: string) => createHash("sha256").update(v).digest("hex");

describe("Meta Conversions API payload", () => {
  const payload = buildMetaPayload(
    {
      name: "Purchase",
      eventId: purchaseEventId("abc"),
      url: "https://yours3dindia.com/order/abc",
      time: 1_800_000_000,
      user: { phone: "98765 43210", email: " Asha@Example.COM ", name: "Asha Rao", city: "Bengaluru", state: "Karnataka", pincode: "560 086", ip: "1.2.3.4", userAgent: "UA", fbp: "fb.1.1.2", fbc: null },
      custom: { value: 3499, currency: "INR", content_ids: ["solo-figurine"] },
    },
    "TEST123",
  );
  const ev = payload.data[0];
  const u = ev.user_data as Record<string, unknown>;

  it("hashes normalised personal data and adds the 91 country code to phones", () => {
    expect(u.ph).toEqual([sha("919876543210")]);
    expect(u.em).toEqual([sha("asha@example.com")]);
    expect(u.fn).toEqual([sha("asha")]);
    expect(u.ln).toEqual([sha("rao")]);
    expect(u.ct).toEqual([sha("bengaluru")]);
    expect(u.zp).toEqual([sha("560086")]);
    expect(u.country).toEqual([sha("in")]);
  });

  it("keeps IP, user agent and the Pixel cookie unhashed and drops empty fields", () => {
    expect(u.client_ip_address).toBe("1.2.3.4");
    expect(u.client_user_agent).toBe("UA");
    expect(u.fbp).toBe("fb.1.1.2");
    expect("fbc" in u).toBe(false);
  });

  it("uses the shared event id, website source and the test code", () => {
    expect(ev.event_id).toBe("purchase-abc");
    expect(ev.action_source).toBe("website");
    expect(ev.event_time).toBe(1_800_000_000);
    expect(payload.test_event_code).toBe("TEST123");
    expect(ev.custom_data).toEqual({ value: 3499, currency: "INR", content_ids: ["solo-figurine"] });
  });

  it("reads _fbp and _fbc from the cookie header", () => {
    const h = new Headers({ cookie: "a=1; _fbp=fb.1.111.222; _fbc=fb.1.333.abc", "user-agent": "Mozilla" });
    expect(metaRequestContext(h, "9.9.9.9")).toEqual({ fbp: "fb.1.111.222", fbc: "fb.1.333.abc", ip: "9.9.9.9", userAgent: "Mozilla" });
  });
});

describe("studio lead → Meta Lead (owner, 5 Nov 2026)", () => {
  it("is a Lead with the browser Pixel's event id, the hashed WhatsApp number and the Pixel cookies", () => {
    const sessionId = "4fdcb721-c08a-4d02-842e-a964191fdd1c";
    const event = studioLeadEvent({
      sessionId,
      origin: "https://yours3dindia.com",
      whatsapp: "919812345678",
      name: "Riya",
      context: { fbp: "fb.1.1730800000.123", fbc: "fb.1.1730800000.IwAR", ip: "203.0.113.7", userAgent: "Mozilla/5.0" },
    });
    expect(event.eventId).toBe(studioLeadEventId(sessionId)); // same id as the Pixel → counted once
    const body = buildMetaPayload(event);
    const e = body.data[0] as unknown as { event_name: string; event_id: string; event_source_url: string; user_data: Record<string, unknown>; custom_data: Record<string, unknown> };
    expect(e.event_name).toBe("Lead");
    expect(e.event_source_url).toBe(`https://yours3dindia.com/s/${sessionId}`);
    expect(e.user_data.ph).toEqual([sha("919812345678")]);
    expect(e.user_data.fbp).toBe("fb.1.1730800000.123");
    expect(e.user_data.fbc).toBe("fb.1.1730800000.IwAR");
    expect(e.custom_data).toMatchObject({ content_name: "studio", currency: "INR", value: 100 });
    expect(JSON.stringify(body)).not.toContain("9812345678");
  });
});
