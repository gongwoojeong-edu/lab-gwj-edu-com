import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SkeletonKeyEditor } from "@/components/learning/SkeletonKeyEditor";
import { addMissingTeacherPatterns, canEditSkeleton, excludeNeverFromVerbs, hasExpletiveSubject, MANUAL_SKELETON_MODEL, reusableSkeleton, validateSkeletonEdit } from "../../supabase/functions/analysis-skeleton/editPolicy";
import { checkSkeleton, requiresMainSubjectPattern, type SkeletonItem } from "../../supabase/functions/_shared/skeletonPolicy";

const mocks = vi.hoisted(() => ({ ensure: vi.fn(), save: vi.fn() }));
vi.mock("@/lib/analysisSkeleton", async importOriginal => ({ ...await importOriginal<typeof import("@/lib/analysisSkeleton")>(), ensureSkeleton: mocks.ensure, saveSkeleton: mocks.save }));
vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));
const english = "Sometimes I lie, but it never works.";
const words = english.split(" ");
const items: SkeletonItem[] = [
  { element: "S", clause: "main", start: 1, end: 1, head: 1 },
  { element: "V", clause: "main", start: 2, end: 2, head: 2 },
  { element: "S", clause: "main", start: 4, end: 4, head: 4 },
  { element: "V", clause: "main", start: 5, end: 6, head: 6 },
];
describe("뼈대 정답 수정 정책", () => {
  it("진주어 형식 없는 교사 정답은 저장·재조회·형식 보충에서 유지하고 일반 주어는 형식이 필요하다", () => {
    const w = "It's essential to approach it.".split(" ");
    const key: SkeletonItem[] = [
      { element: "S", clause: "main", start: 0, end: 0, head: 0, pattern: "2V" },
      { element: "V", clause: "main", start: 0, end: 0, head: 0 },
      { element: "C", clause: "main", start: 1, end: 1, head: 1 },
      { element: "S", clause: "main", start: 2, end: 4, head: 2 },
      { element: "toV", clause: "verbal", start: 2, end: 4, head: 3, usage: "명사" },
    ];
    expect(validateSkeletonEdit(key, w)).toEqual(key);
    expect(key.some(i => requiresMainSubjectPattern(i, key, w) && !i.pattern)).toBe(false);
    expect(addMissingTeacherPatterns(key, key.map(i => i.element === "S" ? { ...i, pattern: "2V" } : i), w)).toEqual(key);
    const missingDummy = key.map((i, n) => n === 0 ? { ...i, pattern: undefined } : i);
    expect(missingDummy.some(i => requiresMainSubjectPattern(i, missingDummy, w) && !i.pattern)).toBe(true);
    const explicit = key.map((i, n) => n === 3 ? { ...i, pattern: "2V" as const } : i);
    expect(addMissingTeacherPatterns(explicit, key, w)).toEqual(explicit);
  });
  it("there를 주어로 잡은 정답만 걸러 내고, 뒤의 명사가 주어인 정답은 둔다", () => {
    const w = "There are many ways to deal with stress.".split(" ");
    expect(hasExpletiveSubject([{ element: "S", clause: "main", start: 0, end: 0, head: 0, pattern: "2V" }], w)).toBe(true);
    expect(hasExpletiveSubject([{ element: "S", clause: "main", start: 2, end: 7, head: 3, pattern: "1V" }], w)).toBe(false);
  });
  it("규칙을 올려도 원장 수정 범위·성분·형식은 보존하고 누락 형식만 보충한다", () => {
    const teacher: SkeletonItem[] = [{ ...items[0], start: 0 }, { ...items[2], pattern: "3V" }];
    const generated: SkeletonItem[] = [{ ...items[0], pattern: "1V" }, { ...items[2], pattern: "1V" }];
    expect(addMissingTeacherPatterns(teacher, generated)).toEqual([{ ...teacher[0], pattern: "1V" }, teacher[1]]);
    expect(addMissingTeacherPatterns(teacher, [generated[1]])).toBeNull();
  });
  it("never은 제외하고 works만 동사로 채점한다", () => {
    const corrected = excludeNeverFromVerbs(items, words);
    expect(corrected[3]).toEqual({ element: "V", clause: "main", start: 6, end: 6, head: 6 });
    expect(checkSkeleton(corrected, corrected.map((i, n) => ({ ...i, ownerId: String(n) })), words, "L04").passed).toBe(true);
    expect(checkSkeleton(corrected, [{ ownerId: "never", element: "V", start: 5, end: 5 }], words, "L04").unmet).toContainEqual(corrected[3]);
  });
  it("선생님·관리자만 수정하며 학생은 수정하지 못한다", () => {
    expect(canEditSkeleton(["student"])).toBe(false);
    expect(canEditSkeleton(["teacher"])).toBe(true);
    expect(canEditSkeleton(["admin"])).toBe(true);
  });
  it("수정한 정답은 일반 조회에서 다시 생성하지 않는다", () => {
    expect(reusableSkeleton(MANUAL_SKELETON_MODEL, "ai#verbals1")).toBe(true);
    expect(reusableSkeleton("old-ai", "ai#verbals1")).toBe(false);
  });
  it("범위 밖·중심 단어 오류와 주절 동사가 없는 저장을 거부한다", () => {
    expect(validateSkeletonEdit(items, words)).toEqual(items);
    expect(validateSkeletonEdit([{ ...items[3], start: 6, head: 5 }], words)).toBeNull();
    expect(validateSkeletonEdit([{ ...items[3], end: 7 }], words)).toBeNull();
    expect(validateSkeletonEdit([items[0]], words)).toBeNull();
  });
});
describe("승인창 뼈대 정답 편집", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.ensure.mockResolvedValue({ items }); mocks.save.mockResolvedValue(items); });
  const open = () => {
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}><SkeletonKeyEditor sentenceId="1-1-alt38-18" english={english} /></QueryClientProvider>);
    fireEvent.click(screen.getByRole("button", { name: "뼈대 정답 수정" }));
  };
  it("동사 시작 단어를 works로 수정하고 정답만 저장한다", async () => {
    open();
    fireEvent.change(await screen.findByLabelText("4번 시작 단어"), { target: { value: "6" } });
    fireEvent.click(screen.getByRole("button", { name: "정답 저장" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith("1-1-alt38-18", english, [...items.slice(0, 3), { ...items[3], start: 6 }]));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
  it("저장 실패 시 수정 내용을 유지하고 재시도할 수 있다", async () => {
    mocks.save.mockRejectedValueOnce(new Error("연결 오류")); open();
    fireEvent.change(await screen.findByLabelText("4번 시작 단어"), { target: { value: "6" } });
    fireEvent.click(screen.getByRole("button", { name: "정답 저장" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("입력은 유지됩니다");
    expect(screen.getByLabelText("4번 시작 단어")).toHaveValue("6");
    fireEvent.click(screen.getByRole("button", { name: "정답 저장" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(2));
  });
  it("원장님이 주절 주어의 문장 형식 정답을 수정할 수 있다", async () => {
    mocks.ensure.mockResolvedValue({ items: items.map(i => i.element === "S" ? { ...i, pattern: "1V" } : i) });
    open();
    fireEvent.change(await screen.findByLabelText("1번 문장 형식"), { target: { value: "3V" } });
    fireEvent.click(screen.getByRole("button", { name: "정답 저장" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith("1-1-alt38-18", english, [
      { ...items[0], pattern: "3V" }, items[1], { ...items[2], pattern: "1V" }, items[3],
    ]));
  });
});

it("새 접속사만 보충하고 선생님이 고친 접속사와 뼈대는 보존한다", () => {
  const old: SkeletonItem = { element: "conjunction", clause: "main", start: 3, end: 3, head: 3, grammarId: "상관" };
  const added: SkeletonItem = { element: "conjunction", clause: "verbal", start: 7, end: 7, head: 7, grammarId: "병렬" };
  const teacher = [...items.map(i => i.element === "S" ? { ...i, pattern: "1V" as const } : i), old];
  expect(addMissingTeacherPatterns(teacher, [{ ...old, grammarId: "병렬" }, added])).toEqual([...teacher, added]);
});
