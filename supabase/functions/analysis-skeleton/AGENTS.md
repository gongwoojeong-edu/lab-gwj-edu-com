# Analysis skeleton rules
- Resolve signed-in user's teacher-approved analysis_skip_requests before generation/grading; approval is authoritative even if a stale check cleared passed_at, so checks cannot revoke a skip.
- Existential there/here is an adverb, never S: the noun after the verb is S; hasExpletiveSubject regenerates stale AI keys that say otherwise but keeps teacher-edited keys.
- Never bypass the AI skeleton gate for admin answer keys (owner decision 2026-12-16); admin keys only feed the separate ★required rule.
- Use the passage textbook's curriculum level, never the student's actual grade: verbals (correct grammar-table choice) and PP are required for L01–L06 and optional for L07–L10; conjunction choices are required for both, alongside main-clause S/V/O/C and subordinate-clause V/O/C. Accept both noun and adjective usage for "no choice but to V". Bump SKELETON_RULES_VERSION only when generated AI items change, not when pass requirements change.
- Check the skeleton on first learning and active redo when no pass exists, but do not send past-translation viewing back to analysis.
- Enforce items added by a rules version only when the request sends that `rules` value; stale published clients cannot send the new evidence and would otherwise be locked out.
- Allow staff-only validated skeleton edits from the approval dialog; preserve teacher-versioned items on ordinary reads and never change student submissions when editing the key.

- Explicit staff approval of either skip or review requests grants translation access; pending/rejected requests never grant bypass, and review decisions require a reply.
- When AI generation fails, grade with the stored key that only lacks sentence patterns (unsaved, never for stale expletive-subject keys) and keep the staff review dialog usable without a key; an AI/credit outage must not stop class.
