import { describe, expect, it } from "vitest";
import { classKey, sortStudents } from "@/lib/studentSort";

const order = (names: (string | null)[]) =>
  sortStudents(names.map((n) => ({ orbit_class_name: n }))).map((s) => s.orbit_class_name);

describe("반 이름 정렬", () => {
  it("P 체제 반명은 P 숫자, 라벨 순으로 묶고 반 없는 학생은 맨 뒤에 둔다", () => {
    expect(order(["P8-A", null, "P5-B", "P4-C 예비중1", "P5-A"])).toEqual([
      "P4-C 예비중1", "P5-A", "P5-B", "P8-A", null,
    ]);
  });

  it("옛 반명과 섞여도 초등·중등·고등 순서를 유지한다", () => {
    expect(order(["P5-A", "고등영어 A", "초등영어 B", "중등영어 C"])).toEqual([
      "초등영어 B", "중등영어 C", "고등영어 A", "P5-A",
    ]);
  });

  it("같은 P 숫자 안에서는 수업 시작 시각이 먼저다", () => {
    const sorted = sortStudents([
      { orbit_class_name: "P5-A", orbit_class_schedule: { MON: "17:00" } },
      { orbit_class_name: "P5-B", orbit_class_schedule: { MON: "14:40" } },
    ]);
    expect(sorted[0].orbit_class_name).toBe("P5-B");
    expect(classKey("P5-A").school).toBe(classKey("P5-B").school);
  });
});
