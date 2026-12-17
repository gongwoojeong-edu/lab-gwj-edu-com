export interface UnitOrderRow {
  id: string;
  textbook_id: string;
  unit_no: number;
}

export interface UnitAccessWorkflowRow {
  unit_id: string;
  status: string;
}

/** 기존 규칙 유지: 첫 유닛은 열고, 이후 유닛은 같은 권의 바로 이전 유닛이 completed여야 연다. */
export function buildUnitAccessMap(
  unitIds: string[],
  textbookUnits: UnitOrderRow[],
  workflows: UnitAccessWorkflowRow[],
): Record<string, boolean> {
  const unitsById = new Map(textbookUnits.map((unit) => [unit.id, unit]));
  const statusByUnit = new Map(workflows.map((workflow) => [workflow.unit_id, workflow.status]));

  return Object.fromEntries(unitIds.map((unitId) => {
    const current = unitsById.get(unitId);
    // 과거 단건 조회는 유닛을 찾지 못하면 이전 유닛이 없는 것으로 처리했다.
    if (!current) return [unitId, true];
    const previous = textbookUnits
      .filter((unit) => unit.textbook_id === current.textbook_id && unit.unit_no < current.unit_no)
      .sort((a, b) => b.unit_no - a.unit_no)[0];
    return [unitId, !previous || statusByUnit.get(previous.id) === "completed"];
  }));
}
