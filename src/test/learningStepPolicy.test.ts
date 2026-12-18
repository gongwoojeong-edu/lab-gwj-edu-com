import { describe, expect, it } from "vitest";
import { allowsRelearningTranslation, teacherRelearningStep, relearningEntryState, resolveRelearningChoice, resumeRelearningStep } from "@/lib/learningStepPolicy";

describe("재학습 시작 단계", () => {
  it("선생님 지정은 학생의 다른 시작 선택으로 바뀌지 않는다", () => {
    expect(resolveRelearningChoice("pre", "translation")).toBe("pre");
    expect(resolveRelearningChoice("analysis", "translation")).toBe("analysis");
    expect(resolveRelearningChoice(null, "translation")).toBe("translation");
  });
  it("현재 요청의 단어를 완료하면 새로고침해도 다음 단계로 이어간다", () => {
    expect(resumeRelearningStep("pre", false, true, true)).toBe("pre");
    expect(resumeRelearningStep("pre", true, false, false)).toBe("wordtest");
    expect(resumeRelearningStep("pre", true, true, false)).toBe("analysis");
    expect(resumeRelearningStep("pre", true, true, true)).toBe("translation");
  });
  it.each(["pre", "analysis", "translation"] as const)("진행 중인 선생님 요청의 %s 시작 위치를 사용한다", (step) => {
    expect(teacherRelearningStep(true, "redo", step)).toBe(step);
    expect(teacherRelearningStep(false, "redo", step)).toBeNull();
    expect(teacherRelearningStep(true, "good", step)).toBeNull();
  });
  it("과거 지정 없는 요청은 학생 선택을 유지한다", () => {
    expect(teacherRelearningStep(true, "redo", null)).toBeNull();
    expect(teacherRelearningStep(true, "redo", "unknown")).toBeNull();
  });
  it("단어부터 시작할 때 화면 완료 플래그를 모두 해제한다", () => {
    expect(relearningEntryState("pre")).toEqual({ preDone: false, wordtestDone: false, analysisDone: false, translationDone: false });
  });
  it("구문분석부터 시작할 때 단어를 다시 요구하지 않는다", () => {
    expect(relearningEntryState("analysis")).toEqual({ preDone: true, wordtestDone: true, analysisDone: false, translationDone: false });
  });
  it("한글해석만 시작할 때 분석을 다시 요구하지 않는다", () => {
    expect(relearningEntryState("translation")).toEqual({ preDone: true, wordtestDone: true, analysisDone: true, translationDone: false });
  });
  it("재학습에서 한글해석을 선택한 경우만 분석 재검사를 건너뛴다", () => {
    expect(allowsRelearningTranslation(true, "translation")).toBe(true);
    expect(allowsRelearningTranslation(true, "analysis")).toBe(false);
    expect(allowsRelearningTranslation(false, "translation")).toBe(false);
    expect(allowsRelearningTranslation(true, null)).toBe(false);
  });
});