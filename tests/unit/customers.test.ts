import { describe, expect, it } from "vitest";
import { customersCsv, metaAudienceCsv, type Customer } from "@/lib/data/customers";
import { orderNo } from "@/lib/utils";

const base: Customer = {
  phone: "919876543210",
  name: "Asha Rao",
  email: "Asha@Example.com",
  line1: "12 MG Road, Flat 4B",
  line2: "",
  city: "Pune",
  state: "Maharashtra",
  pincode: "411001",
  firstSeen: new Date("2026-10-01T10:00:00Z"),
  lastSeen: new Date("2026-10-02T10:00:00Z"),
  orders: 2,
  paidOrders: 1,
  spentInr: 4999,
  lastOrderNumber: 7,
  sources: ["order", "studio"],
  marketing: true,
};

describe("order numbers", () => {
  it("pads to five digits", () => {
    expect(orderNo(1)).toBe("#00001");
    expect(orderNo(123)).toBe("#00123");
    expect(orderNo(123456)).toBe("#123456");
    expect(orderNo(null)).toBe("");
  });
});

describe("customer CSV exports", () => {
  it("full export quotes commas and keeps every detail", () => {
    const [head, row] = customersCsv([base]).split("\n");
    expect(head).toBe("phone,name,email,address_line1,address_line2,city,state,pincode,orders,paid_orders,total_paid_inr,last_order,first_seen,last_seen,sources,marketing_opt_in");
    expect(row).toContain('"12 MG Road, Flat 4B"');
    expect(row).toContain("#00007");
    expect(row).toContain("order+studio");
    expect(row.endsWith(",yes")).toBe(true);
  });

  it("neutralises spreadsheet formulas (CSV injection)", () => {
    const evil = customersCsv([{ ...base, name: "=HYPERLINK(\"http://x\")", email: "+1@x" }]).split("\n")[1];
    expect(evil).toContain(`"'=HYPERLINK(""http://x"")"`);
    expect(evil).toContain("'+1@x");
  });

  it("Meta file uses Meta's customer-list columns, lowercased, with value", () => {
    const [head, row] = metaAudienceCsv([base]).split("\n");
    expect(head).toBe("phone,email,fn,ln,ct,st,zip,country,value");
    expect(row).toBe("919876543210,asha@example.com,asha,rao,pune,maharashtra,411001,in,4999");
  });
});
