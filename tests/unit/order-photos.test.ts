import { describe, expect, it } from "vitest";
import { cleanPhotos, MAX_PHOTOS } from "@/lib/order-photos";

describe("cleanPhotos", () => {
  const id = (n: number) => `/api/files/${String(n).padStart(8, "0")}-0000-4000-8000-000000000000`;

  it("keeps only our stored-file URLs, de-duplicated", () => {
    expect(cleanPhotos([id(1), id(1), "https://evil.example/x.jpg", "/api/files/../../etc", 42, id(2)])).toEqual([id(1), id(2)]);
  });

  it("caps the number of photos", () => {
    expect(cleanPhotos(Array.from({ length: 9 }, (_, i) => id(i)))).toHaveLength(MAX_PHOTOS);
  });

  it("treats anything that isn't a list as no photos", () => {
    expect(cleanPhotos(undefined)).toEqual([]);
    expect(cleanPhotos("x")).toEqual([]);
  });
});
