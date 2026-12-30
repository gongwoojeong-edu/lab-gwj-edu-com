import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { missingConjunctionUnits, type SkeletonGateState } from "@/lib/analysisSkeleton";
import { MissingConjunctionWord } from "@/components/analyzer/MissingConjunctionWord";
import type { SentenceToken } from "@/data/sentences";

const english = "zones, speed limits, and directions for turns and stops";
const tokens: SentenceToken[] = [
  { type: "static", text: "zones" }, { type: "static", role: "punct", text: "," },
  { type: "static", text: " speed limits" }, { type: "static", role: "punct", text: "," },
  { type: "static", text: " and directions for turns and stops" },
];
const first = { element: "conjunction" as const, clause: "verbal" as const, grammarId: "병렬", start: 3, end: 3, head: 3 };
const second = { ...first, start: 7, end: 7, head: 7 };
const state: SkeletonGateState = { gate: true, requiredTotal: 2, wrongCount: 3, revealAfter: 3, passedAt: null,
  answers: [first, second], unmet: [second], mine: [null], verbalRequired: false };

describe("빠뜨린 접속사 원문 표시", () => {
  it("앞 and를 고르고 뒤 and가 빠졌으면 문장부호 위치를 보정해 뒤 and만 표시한다", () => {
    expect([...missingConjunctionUnits(state, tokens, english)]).toEqual([9]);
    render(<MissingConjunctionWord word="and" />);
    expect(screen.getByTestId("missing-conjunction-word")).toHaveTextContent("and!");
  });
  it("세 번 오답 전에는 위치를 공개하지 않는다", () => {
    expect(missingConjunctionUnits({ ...state, wrongCount: 2, answers: null }, tokens, english).size).toBe(0);
  });
  it("접속사를 이미 골랐거나 통과한 뒤에는 빠짐 표시를 하지 않는다", () => {
    expect(missingConjunctionUnits({ ...state, mine: [{ ownerId: "and", element: "conjunction", start: 7, end: 7 }] }, tokens, english).size).toBe(0);
    expect(missingConjunctionUnits({ ...state, passedAt: "2026-12-30" }, tokens, english).size).toBe(0);
  });
});