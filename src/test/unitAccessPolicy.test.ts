import { describe, expect, it } from "vitest";
import { buildUnitAccessMap } from "@/lib/unitAccessPolicy";

const units = [
  { id: "a1", textbook_id: "book-a", unit_no: 1 },
  { id: "a2", textbook_id: "book-a", unit_no: 2 },
  { id: "b1", textbook_id: "book-b", unit_no: 1 },
];

describe("유닛 접근 권한 묶음 계산", () => {
  it("첫 유닛은 열고 다음 유닛은 이전 유닛 완료 때만 연다", () => {
    expect(buildUnitAccessMap(["a1", "a2"], units, [{ unit_id: "a1", status: "completed" }])).toEqual({ a1: true, a2: true });
    expect(buildUnitAccessMap(["a2"], units, [{ unit_id: "a1", status: "printed" }])).toEqual({ a2: false });
  });

  it("다른 권의 진도를 이전 유닛으로 사용하지 않는다", () => {
    expect(buildUnitAccessMap(["b1"], units, [{ unit_id: "a2", status: "completed" }])).toEqual({ b1: true });
  });
});
