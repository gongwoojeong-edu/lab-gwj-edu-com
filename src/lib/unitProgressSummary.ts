import { supabase } from "@/integrations/supabase/client";
import { fetchAllPages, fetchInChunks } from "@/lib/paginatedQuery";

export interface UnitWorkbookSummary {
  totalPassages: number;
  completedCodes: string[];
  pendingCodes: string[];
}

interface PassageUnitRow {
  code: string;
  unit_id: string | null;
}

interface UnitProgressRow {
  sentence_id: string;
  word_test_done: boolean | null;
  translation_done: boolean | null;
  analysis_done: boolean | null;
}

/** 한 번 읽어 온 지문·진도 행으로 유닛별 요약을 계산한다. */
export function buildUnitProgressSummaries(
  unitIds: string[],
  passages: PassageUnitRow[],
  progressRows: UnitProgressRow[],
): Record<string, UnitWorkbookSummary> {
  const progressByCode = new Map<string, { w: boolean; t: boolean; a: boolean }>();
  progressRows.forEach((row) => {
    progressByCode.set(row.sentence_id, {
      w: !!row.word_test_done,
      t: !!row.translation_done,
      a: !!row.analysis_done,
    });
  });

  const passagesByUnit = new Map<string, string[]>();
  passages.forEach((passage) => {
    if (!passage.unit_id || !unitIds.includes(passage.unit_id)) return;
    const codes = passagesByUnit.get(passage.unit_id) ?? [];
    codes.push(passage.code);
    passagesByUnit.set(passage.unit_id, codes);
  });

  return Object.fromEntries(unitIds.map((unitId) => {
    const codes = passagesByUnit.get(unitId) ?? [];
    const completedCodes: string[] = [];
    const pendingCodes: string[] = [];
    codes.forEach((code) => {
      const progress = progressByCode.get(code);
      if (progress?.w && progress.t && progress.a) completedCodes.push(code);
      else pendingCodes.push(code);
    });
    return [unitId, { totalPassages: codes.length, completedCodes, pendingCodes }];
  }));
}

/** 여러 유닛의 지문과 학생 진도를 묶어 읽어 유닛 수만큼 반복 요청하지 않는다. */
export async function summarizeUnitProgressMany(
  unitIds: string[],
  studentId: string,
): Promise<Record<string, UnitWorkbookSummary>> {
  const uniqueUnitIds = [...new Set(unitIds)];
  if (uniqueUnitIds.length === 0) return {};

  const passages = await fetchAllPages<PassageUnitRow & { id: string }>((from, to) =>
    supabase
      .from("textbook_passages")
      .select("id, code, unit_id")
      .in("unit_id", uniqueUnitIds)
      .order("id")
      .range(from, to),
  );
  const codes = passages.map((passage) => passage.code);
  const progressRows = codes.length > 0
    ? await fetchInChunks(codes, (ids) =>
        fetchAllPages<UnitProgressRow>((from, to) =>
          supabase
            .from("sentence_progress")
            .select("sentence_id, word_test_done, translation_done, analysis_done")
            .eq("user_id", studentId)
            .in("sentence_id", ids)
            .order("id")
            .range(from, to),
        ),
      )
    : [];

  return buildUnitProgressSummaries(uniqueUnitIds, passages, progressRows);
}
