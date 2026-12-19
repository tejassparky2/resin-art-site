import { describe, expect, it } from "vitest";
import { priceListForAi, quoteOrderingForAi, quotePrice, quoteProduct } from "@/lib/quote";
import { DEFAULT_PRICE_LIST } from "@/lib/site-types";

// Mirrors the live catalog (4 Nov 2026).
const products = [
  { id: "solo-figurine", name: "Solo figurine", sizes: [{ id: "13cm", label: "Small · 13 cm", priceInr: 3499 }, { id: "15cm", label: "Standard · 15 cm", priceInr: 4499 }, { id: "18cm", label: "Large · 18 cm", priceInr: 5499 }] },
  { id: "couple-figurine", name: "Couple figurine", sizes: [{ id: "13cm", label: "Small · 13 cm", priceInr: 5999 }, { id: "15cm", label: "Standard · 15 cm", priceInr: 6999 }, { id: "18cm", label: "Large · 18 cm", priceInr: 7999 }] },
  { id: "religious-models", name: "Religious Models", sizes: [{ id: "standard-13-cm", label: "Standard · 13 cm", priceInr: 3499 }, { id: "large", label: "Large", priceInr: 4499 }, { id: "xl", label: "XL", priceInr: 5499 }] },
  { id: "custom-keychains", name: "Custom Keychains", sizes: [{ id: "standard", label: "Standard", priceInr: 999, bulkMinQty: 10, bulkPriceInr: 499 }] },
];
const q = (type: Parameters<typeof quotePrice>[0]["type"], sizeStep = 0, people = 3, qty = 1) => {
  const r = quotePrice({ type, sizeStep, people, qty }, products);
  if (!r.ok) throw new Error(r.error);
  return r;
};

describe("price calculator (owner's price list)", () => {
  it("family: ₹7,499 for 3 at 13 cm, +₹1,000 per size, +₹1,500 per extra person", () => {
    expect(q("family", 0, 3).total).toBe(7499);
    expect(q("family", 1, 3).total).toBe(8499);
    expect(q("family", 2, 3).total).toBe(9499);
    expect(q("family", 1, 5).total).toBe(8499 + 3000);
    expect(q("family", 0, 1).total).toBe(7499); // fewer than 3 still prices as 3
  });

  it("pet ₹2,499, person + pet ₹5,499 and person + vehicle at the couple price ₹5,999, each +₹1,000 per size", () => {
    expect(q("pet", 0).total).toBe(2499);
    expect(q("pet", 2).total).toBe(4499);
    expect(q("personPet", 1).total).toBe(6499);
    expect(q("personVehicle", 0).total).toBe(5999);
    expect(q("personVehicle", 2).total).toBe(7999);
    expect(q("personVehicle", 3).total).toBe(8999);
    expect(q("personVehicle").title).toContain("vehicle");
    expect(q("personObject", 1).total).toBe(6499);
    expect(q("personObject").title).toContain("big object");
  });

  it("catalog items use the live price for the chosen size", () => {
    expect(q("solo", 1).total).toBe(4499);
    expect(q("couple", 2).total).toBe(7999);
    expect(q("religious", 0).total).toBe(3499);
    expect(q("couple", 0, 3, 2).total).toBe(11998);
  });

  it("keychains switch to the bulk price at 10", () => {
    expect(q("keychain", 0, 3, 9).total).toBe(8991);
    expect(q("keychain", 0, 3, 9).note).toContain("₹499");
    expect(q("keychain", 0, 3, 10).total).toBe(4990);
  });

  it("corporate is ₹2,099 each from 10 pieces, solo price below that", () => {
    const team = q("corporate", 0, 3, 12);
    expect(team.each).toBe(2099);
    expect(team.total).toBe(25188);
    expect(team.sizeId).toBe("13cm");
    const small = q("corporate", 0, 3, 6);
    expect(small.each).toBe(3499);
    expect(small.note).toContain("Add 4 more");
  });

  it("says so when a catalog product is missing", () => {
    expect(quotePrice({ type: "solo", sizeStep: 0, people: 3, qty: 1 }, []).ok).toBe(false);
  });
});

describe("ghost catalog for the studio AI (order card + payment link, not on the website)", () => {
  it("family ids carry the number of people and price every size", () => {
    const f = quoteProduct("family-figurine-4")!;
    expect(f.name).toBe("Family figurine (4 people)");
    expect(f.sizes.map((s) => [s.id, s.priceInr])).toEqual([
      ["13cm", 8999],
      ["15cm", 9999],
      ["18cm", 10999],
      ["20cm", 11999],
    ]);
    expect(quoteProduct("family-figurine-3")!.sizes[0].priceInr).toBe(7499);
    expect(quoteProduct("family-figurine-2")).toBeNull();
    expect(quoteProduct("family-figurine-13")).toBeNull();
  });

  it("pets, vehicles and big objects; catalog ids aren't ghosts", () => {
    expect(quoteProduct("pet-figurine")!.sizes.map((s) => s.priceInr)).toEqual([2499, 3499, 4499, 5499]);
    expect(quoteProduct("person-pet-figurine")!.sizes.map((s) => s.priceInr)).toEqual([5499, 6499, 7499, 8499]);
    expect(quoteProduct("person-vehicle-figurine")!.name).toBe("Person + vehicle figurine");
    expect(quoteProduct("person-object-figurine")!.sizes[2].priceInr).toBe(7499);
    expect(quoteProduct("solo-figurine")).toBeNull();
    expect(quoteProduct("corporate")).toBeNull();
  });

  it("a person with 2–4 pets: +₹2,000 per extra pet (owner, 1 Dec 2026)", () => {
    const pets = (n: number, sizeStep = 0) => {
      const r = quotePrice({ type: "personPet", sizeStep, people: 3, qty: 1, pets: n }, products);
      if (!r.ok) throw new Error(r.error);
      return r;
    };
    expect([0, 1, 2].map((s) => pets(2, s).total)).toEqual([7499, 8499, 9499]);
    expect(pets(2).title).toBe("Person + 2 pets figurine, Small · 13 cm");
    expect(pets(2).lines).toEqual(["Person + pet figurine · Small · 13 cm: ₹5,499", "+ 1 extra pet × ₹2,000 = ₹2,000"]);
    expect(pets(3).total).toBe(9499);
    expect(pets(9).total).toBe(pets(4).total); // capped at 4
    expect(pets(1).total).toBe(5499);
    expect(quoteProduct("person-pet-figurine-2")!.sizes.map((s) => s.priceInr)).toEqual([7499, 8499, 9499, 10499]);
    expect(quoteProduct("person-pet-figurine-2")!.name).toBe("Person + 2 pets figurine");
    expect(quoteProduct("person-pet-figurine-1")).toBeNull();
    expect(quoteProduct("person-pet-figurine-5")).toBeNull();
    expect(priceListForAi()).toContain("with 2 pets: ₹7,499 (13 cm), ₹8,499 (15 cm), ₹9,499 (18 cm)");
    expect(quoteOrderingForAi()).toContain('"person-pet-figurine-2" for two pets');
  });

  it("tells the AI the ids, and to hand off corporate and unlisted combinations", () => {
    const t = quoteOrderingForAi();
    expect(t).toContain('"family-figurine-4"');
    expect(t).toContain('"person-object-figurine"');
    expect(t).toMatch(/Corporate[\s\S]*requestHuman/);
  });
});

describe("editable price list (Admin → Products → Price list)", () => {
  const pl = { ...DEFAULT_PRICE_LIST, familyBase3: 7999, familyExtraPerson: 2000, petBase: 2999, personPlusSizeStep: 1500, personVehicleSizeStep: 1500, corporateEach: 2199, corporateMinQty: 15 };

  it("the calculator uses the saved prices", () => {
    const qp = (type: Parameters<typeof quotePrice>[0]["type"], sizeStep = 0, people = 3, qty = 1) => {
      const r = quotePrice({ type, sizeStep, people, qty }, products, pl);
      if (!r.ok) throw new Error(r.error);
      return r;
    };
    expect(qp("family", 1, 4).total).toBe(7999 + 1000 + 2000);
    expect(qp("pet").total).toBe(2999);
    expect(qp("personVehicle", 2).total).toBe(5999 + 3000);
    expect(qp("corporate", 0, 3, 15).each).toBe(2199);
    expect(qp("corporate", 0, 3, 12).note).toContain("Add 3 more");
    expect(qp("couple", 1).total).toBe(6999); // catalog items don't change
  });

  it("the studio AI's price list and ghost catalog follow it too", () => {
    expect(priceListForAi(pl)).toContain("₹7,999 (13 cm)");
    expect(priceListForAi(pl)).toContain("₹2,199 each for 15 or more");
    expect(quoteOrderingForAi(pl)).toContain("(15+ different people");
    expect(quoteProduct("family-figurine-5", pl)!.sizes.map((s) => s.priceInr)).toEqual([11999, 12999, 13999, 14999]);
    expect(quoteProduct("pet-figurine", pl)!.sizes[0].priceInr).toBe(2999);
  });
});
