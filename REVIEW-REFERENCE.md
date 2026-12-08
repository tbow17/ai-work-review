# Review reference

Use this checklist before changing a project and after each round of fixes. Keep the target directory, goal, font list, and exclusions the same so the passes are comparable.

| Criterion | Automated evidence | Review by a person |
| --- | --- | --- |
| Consistency | Primary font declarations in CSS, HTML styles, and static JSX style objects | Verify computed typography across routes, breakpoints, and component states. |
| Accuracy | TypeScript diagnostics and HTML/CSS parse errors | Run the target’s tests and check behavior and factual claims. Browser globals may need type declarations. |
| Content | Missing full-page titles and signs of incomplete visible copy | Check coverage, completeness, and relevance against the actual task. |
| Repetition | Matching function bodies and repeated text segments | Check whether repetitions are intentional and worth consolidating. |
| Unused code | TypeScript’s unused local and parameter diagnostics | Trace framework entry points, exports, configuration, and dynamic references before deleting anything else. |
| Quality | Image alt attributes, document language, viewport and zoom, form labels, frame names, possible focus-outline removal, and motion signals | Check keyboard focus, zoom and reflow, contrast, computed styles, measured load and interaction, and recovery from errors. |
| Wording | A shortlist of vague promotional phrases | Check clarity, tone, specificity, and accuracy in context. |
| Fit to project goal | A stated goal and the presence of configured required files | Demonstrate each user journey or acceptance criterion. |

Each scored criterion starts at 10. Every error subtracts 3, every warning 2, and every note 1, with a floor of zero. A criterion with no evidence and no findings stays unscored. The overall score weights the eight criteria equally, counts unscored criteria as zero, and rounds down to one decimal. A 10 means the available evidence satisfied these automated rules. Confirm the human-review column before calling a project complete.

Use the [website quality reference](WEBSITE-QUALITY.md) to choose examples by site type, test the main user task, and document browser evidence. Standards-based findings include their reference URL in JSON. HTML page checks use full documents, with form and frame checks limited to names identifiable in static markup. The CSS focus check flags a common pattern for browser verification. Automated results do not establish WCAG conformance or measure Core Web Vitals.

## Fix and repeat

1. Record the first scan and its findings before editing. Fix incorrect behavior and high-priority findings first.
2. Use `--fix` for supported deletions. It removes single, comment-free, block-scoped `const` statements with primitive literal initializers when TypeScript reports the binding unused and the statement boundary is safe to remove. It skips files with dynamic scope markers or other compiler errors. Review flags on imports, exports, parameters, and declarations with possible side effects manually.
3. Run the project’s own checks and review the diff. The tool rescans after automatic edits until the automated score reaches 10, there are no supported edits left, or the pass limit is reached. Use the remaining findings and evidence gaps to guide manual changes, then rerun on the same target.

## Coverage

- The scan covers UTF-8 JavaScript, TypeScript, JSX, TSX, HTML, CSS, and Markdown files up to 1 MiB. It classifies them as code, markup, styles, or documentation. File and directory symlinks, common generated folders, exclusions from the project-root `.gitignore`, and configured ignore patterns are skipped. TypeScript reads compiler options from a root `tsconfig.json` or `jsconfig.json` when present and enables its unused checks for the scan.
- This is a static review. It has limited visibility into fonts applied through utility classes, conditional styles, browser state, and dynamically constructed copy. Motion checks recognize simple reduced-motion overrides in the same stylesheet. Font, motion, wording, and duplication findings are signals for a reviewer and cannot establish who wrote the source.
- The text report shows scores for every pass and findings from the final scan. JSON retains every pass, findings, file inventory, and each deletion. Exit status is 0 for a completed review, 1 for a score below a supplied threshold, or 2 for an execution error.
