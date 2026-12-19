import { describe, expect, it } from "vitest";
import { cleanSentOn, cleanTrackingId, DEFAULT_COURIERS, isCourierLink, trackUrl } from "@/lib/couriers";
import { leftLabel, printedHours, serviceMoment, serviceStatus, totalHours } from "@/lib/maintenance";

describe("courier tracking links", () => {
  const of = (name: string) => DEFAULT_COURIERS.find((c) => c.name === name);

  it("puts the number in each courier's own page; Porter has none", () => {
    expect(trackUrl(of("DTDC"), "D12345678")).toBe("https://www.dtdc.com/track-your-shipment/?awb=D12345678");
    expect(trackUrl(of("Blue Dart"), "12345678901")).toBe("https://www.bluedart.com/trackdartresultthirdparty?trackFor=0&trackNo=12345678901");
    expect(trackUrl(of("Professional Courier"), "BLR123456789")).toBe("https://www.tpcindia.com/track-info.aspx?id=BLR123456789&type=0&service=0");
    expect(trackUrl(of("Porter"), "12345")).toBeNull();
    expect(trackUrl(of("DTDC"), null)).toBeNull();
    expect(trackUrl({ name: "X", link: "https://x.in/t?n={id}" }, "A/1&b=2")).toBe("https://x.in/t?n=A%2F1%26b%3D2");
  });

  it("takes only https pages of a fixed site", () => {
    expect(isCourierLink("https://stcourier.com/track/shipment")).toBe(true);
    expect(isCourierLink("https://x.in?id={id}")).toBe(true);
    for (const bad of ["http://x.in/{id}", "javascript:alert(1)", "https://{id}.evil.com/", "https://x.in@evil.com/{id}", "x.in/{id}", ""]) expect(isCourierLink(bad), bad).toBe(false);
  });

  it("cleans the number and the date", () => {
    expect(cleanTrackingId(" D1234 5678 ")).toBe("D12345678");
    expect(cleanTrackingId("12")).toBeNull();
    expect(cleanTrackingId("<b>12345</b>")).toBeNull();
    expect(cleanSentOn("2026-12-17", "2026-12-17")).toBe("2026-12-17");
    expect(cleanSentOn("2026-12-18", "2026-12-17")).toBeNull();
  });
});

describe("maintenance in print hours", () => {
  const hour = (hours: number, at: string, printer: "U1" | "A1" = "U1") => ({ printer, hours, at });
  const log = [hour(23.67, "2026-12-12T10:00:00Z"), hour(15.82, "2026-12-15T10:00:00Z"), hour(31.06, "2026-12-17T10:00:00Z"), hour(9, "2026-12-17T10:00:00Z", "A1")];
  const done = [{ printer: "U1" as const, kind: "quarter" as const, doneOn: "2026-12-13", at: "2026-12-13T10:00:00Z" }];

  it("a bigger service resets the smaller ones, never the other way round", () => {
    expect(serviceStatus("regular", "U1", log, done)).toEqual({ since: 46.9, left: 253.1, last: "2026-12-13" });
    expect(serviceStatus("quarter", "U1", log, done)).toEqual({ since: 46.9, left: 953.1, last: "2026-12-13" });
    expect(serviceStatus("pogo", "U1", log, done)).toEqual({ since: 70.6, left: 1429.4, last: null });
    expect(totalHours(log, "A1")).toBe(9);
  });

  it("says what is left, or how far over", () => {
    expect([253.1, 0, -12.2].map(leftLabel)).toEqual(["253 h left", "Due now", "Due now, 12 h over"]);
  });

  it("an earlier day counts again from the end of that day in India", () => {
    const now = new Date("2026-12-17T16:00:00Z");
    expect(serviceMoment("2026-12-17", "2026-12-17", now)).toBe(now);
    expect(serviceMoment("2026-12-15", "2026-12-17", now).toISOString()).toBe("2026-12-15T18:29:59.000Z");
  });

  it("a failed print counts what it ran, without the wait at a pause", () => {
    const piece = { startedAt: new Date("2026-12-17T00:00:00Z"), hours: 10, pauses: [{ h: 4 }], resumes: [] as { h: number; at: string }[] };
    expect(printedHours(piece, new Date("2026-12-17T03:00:00Z"))).toBe(3);
    expect(printedHours(piece, new Date("2026-12-17T09:00:00Z"))).toBe(4); // still waiting at the pause
    piece.resumes = [{ h: 4, at: "2026-12-17T06:00:00Z" }];
    expect(printedHours(piece, new Date("2026-12-17T07:30:00Z"))).toBe(5.5);
    expect(printedHours(piece, new Date("2026-12-18T07:30:00Z"))).toBe(10);
  });
});
