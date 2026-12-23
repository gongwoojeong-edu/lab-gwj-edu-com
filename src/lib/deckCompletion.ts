import { supabase } from "@/integrations/supabase/client";
import { fetchAllPages, fetchInChunks } from "@/lib/paginatedQuery";

interface DeckProgress {
  sentence_id: string;
  assignment_id: string | null;
  status: string | null;
}
interface DeckAssignment {
  id: string;
  sentence_id: string | null;
  round_no: number | null;
}

/** Deck continuation counts first-round assignment completion, not later repeat rounds.
 * This does not change assignment completion, final approval or redo eligibility. */
export function completedDeckCodes(progress: DeckProgress[], assignments: DeckAssignment[]): Set<string> {
  const firstRounds = new Map(assignments
    .filter((a) => a.round_no == null || a.round_no <= 1)
    .map((a) => [a.id, a.sentence_id]));
  return new Set(progress.filter((p) => {
    if (!p.assignment_id) return p.status === "pass" || p.status === "fail";
    return p.status === "pass" && firstRounds.get(p.assignment_id) === p.sentence_id;
  }).map((p) => p.sentence_id));
}

export async function fetchCompletedDeckCodes(userId: string): Promise<Set<string>> {
  const progress = await fetchAllPages<DeckProgress>((from, to) => supabase
    .from("sentence_progress")
    .select("sentence_id, assignment_id, status")
    .eq("user_id", userId)
    .in("status", ["pass", "fail"])
    .order("id")
    .range(from, to));
  const ids = progress.flatMap((p) => p.assignment_id ? [p.assignment_id] : []);
  const assignments = await fetchInChunks(ids, (chunk) => fetchAllPages<DeckAssignment>((from, to) => supabase
    .from("assignments")
    .select("id, sentence_id, round_no")
    .in("id", chunk)
    .order("id")
    .range(from, to)));
  return completedDeckCodes(progress, assignments);
}