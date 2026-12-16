# Analysis skeleton rules
- Never bypass the AI skeleton gate for admin answer keys (owner decision 2026-12-16); admin keys only feed the separate ★required rule.
- All verbals are required: infinitive usage, gerund noun use, and participle form plus adjective/adverb use (grammar table 5–10); when required rules change, bump SKELETON_RULES_VERSION so stored AI answers regenerate.
- Check the skeleton on first learning and active redo when no pass exists, but do not send past-translation viewing back to analysis.
- Enforce items added by a rules version only when the request sends that `rules` value; stale published clients cannot send the new evidence and would otherwise be locked out.
