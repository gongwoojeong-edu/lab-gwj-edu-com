# Analysis selection
- Define numbered grammar choices and legacy aliases in `src/lib/grammarTable.ts`; the learner and master editor must commit each complete choice atomically so form and role cannot race.
- Store independent extra annotations as `span::<sentence>::<range>::extra-N` owner rows; preserve the range at segment 2 so hydration, grading and workbook readers share the original scope.
- Extra annotations must not replace base owners, change clause depth, or delete another owner's idioms; mobile selectors render inside the analysis drawer to avoid nested-popover dismissal.
- Render the shared numbered choices as a clickable grammar chart, with extra annotations in a separate selector; chart clicks must use the same atomic commit path as the detail editor.
- Keep the S·V·O·C element step always visible under the chart (`MainElementStep`), disabled when the choice is a modifier or automatic; hiding it made learners think the step was removed.
- The chart's 확인 button only collapses the selector and re-saves the open owner; commits stay immediate, so closing without it never loses a choice. Cloud restore must overwrite empty placeholders created by an early click.
