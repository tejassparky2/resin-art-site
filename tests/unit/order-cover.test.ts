import { describe, expect, it } from "vitest";
import { cleanPhoto, orderCover, ownOrderImage } from "@/lib/order-photos";

const file = (n: number) => `/api/files/00000000-0000-4000-8000-00000000000${n}`;

describe("order card picture (owner, 17 Dec 2026: their own piece, not the product image)", () => {
  it("approved design first, then the customer's photo, then the product picture", () => {
    const o = { imageUrl: file(1), approvedImageUrl: null as string | null, photos: [] as string[] };
    expect(orderCover(o)).toBe(file(1));
    expect(ownOrderImage(o)).toBeNull();
    expect(orderCover({ ...o, photos: [file(2), file(3)] })).toBe(file(2));
    expect(orderCover({ ...o, photos: [file(2)], approvedImageUrl: file(4) })).toBe(file(4));
  });

  it("takes only our own stored files", () => {
    expect(cleanPhoto(` ${file(5)} `)).toBe(file(5));
    for (const bad of ["https://evil.example/x.png", "/api/files/../admin", "", null, 3]) expect(cleanPhoto(bad)).toBeNull();
  });
});
