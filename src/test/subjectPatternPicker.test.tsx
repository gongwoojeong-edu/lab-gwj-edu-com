import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SubjectPatternPicker } from "@/components/analyzer/SubjectPatternPicker";
import { patternSubjectForVerb } from "@/lib/verbPattern";

describe("동사 위 문장 형식 선택", () => {
  it("1~5형식 선택을 전달하고 저장된 형식을 다시 표시한다", () => {
    const onChange = vi.fn();
    const view = render(<SubjectPatternPicker verb="gives" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "gives 동사 문장 형식 선택" }));
    fireEvent.click(screen.getByRole("button", { name: "5형식" }));
    expect(onChange).toHaveBeenCalledWith("5V");
    view.rerender(<SubjectPatternPicker verb="gives" value="5V" onChange={onChange} />);
    expect(screen.getByRole("button", { name: "gives 동사 문장 형식 선택" })).toHaveTextContent("5v");
  });
  it("주절 동사의 선택은 종속절 주어가 아닌 기존 주절 기록에 연결한다", () => {
    expect(patternSubjectForVerb('main-v', [
      { ownerId: 'main-s', element: 'S', indices: [0] },
      { ownerId: 'sub-clause', indices: [1,2,3], clause: true },
      { ownerId: 'sub-s', element: 'S', indices: [2] },
      { ownerId: 'main-v', element: 'V', indices: [4] },
    ])).toBe('main-s');
  });
  it("준동사 번호만 고른 주어도 동사 위 형식 선택에 연결한다", () => {
    expect(patternSubjectForVerb("v", [
      { ownerId: "gerund-s", indices: [0, 1], verbalSubjectCandidate: true },
      { ownerId: "v", element: "V", indices: [2] },
    ])).toBe("gerund-s");
    expect(patternSubjectForVerb("v", [
      { ownerId: "v", element: "V", indices: [2] },
      { ownerId: "verbal-o", indices: [3, 4], verbalSubjectCandidate: true },
    ])).toBeUndefined();
  });
  it("동사만 형식 선택 대상이며 도치 문장의 뒤쪽 주어도 연결한다", () => {
    const owners = [{ ownerId: 'v', element: 'V', indices: [0] }, { ownerId: 's', element: 'S', indices: [1,2] }];
    expect(patternSubjectForVerb('v', owners)).toBe('s');
    expect(patternSubjectForVerb('s', owners)).toBeUndefined();
  });
});