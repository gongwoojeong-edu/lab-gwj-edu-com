import { describe, expect, it } from "vitest";
import { sortPassages, swapListOrder } from "@/lib/bookshelfOrder";

describe("saved bookshelf passage order", () => {
  const passages = [
    { passage_no: 1, code: "15-1-alt4" },
    { passage_no: 2, code: "L08-S3V14U15-002" },
    { passage_no: 3, code: "L08-S3V14U15-003" },
  ];

  it("keeps Olympus lesson 14 question 15 in saved order instead of 2,3,1", () => {
    expect(sortPassages([passages[1], passages[2], passages[0]]).map(p => p.passage_no))
      .toEqual([1, 2, 3]);
  });

  it("preserves a teacher's reordered sequence when read back", () => {
    const moved = swapListOrder(passages, 2, 0).map((p, i) => ({ ...p, passage_no: i + 1 }));
    expect(sortPassages([...moved].reverse()).map(p => p.code))
      .toEqual(["L08-S3V14U15-003", "15-1-alt4", "L08-S3V14U15-002"]);
  });

  it("uses code numbers only when stored passage numbers tie", () => {
    expect(sortPassages([
      { passage_no: 1, code: "unit-010" },
      { passage_no: 1, code: "unit-002" },
    ]).map(p => p.code)).toEqual(["unit-002", "unit-010"]);
  });
});