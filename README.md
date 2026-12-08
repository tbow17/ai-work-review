# AI Work Review

A free, local command-line tool for reviewing AI-generated websites. Scan for inconsistent font declarations, repeated code, vague copy, accessibility issues, and unused declarations. Get a score across eight criteria and see where each issue was found. [See a sample report](SAMPLE-REPORT.md).

## Run a review

Install Node.js 22 or later. Download or clone this repository, open its folder in a terminal, and run the following commands. Replace `path/to/project` with the path to the website source you want to inspect.

```sh
npm ci
node review.mjs path/to/project
```

The default scan leaves your files untouched. Add `--fix` to remove supported unused declarations and compare scores before and after the cleanup.

| Command | Result |
| --- | --- |
| `node review.mjs path/to/project --fix` | Record the baseline, remove supported unused declarations, and rescan after each round of edits. |
| `node review.mjs path/to/project --json` | Print an inventory, scores, findings, and edit history in JSON. |
| `node review.mjs path/to/project --fail-under 8` | Exit with status 1 if the final score is below 8. |
| `node review.mjs path/to/project --fix --max-passes 8` | Allow up to eight scans, including the baseline and final scan. |
| `npm test` | Run the automated review and cleanup tests. |

## Describe the project

Create an optional `.review.json` in the project directory. Use forward slashes for paths and name the actual deliverables you expect to find.

```json
{
  "goal": "Help warehouse staff track stock by location",
  "fonts": ["Inter", "JetBrains Mono"],
  "requiredFiles": ["src/inventory.ts", "src/styles.css", "README.md"],
  "ignore": ["examples/", "src/generated/"]
}
```

Without a font list, the tool checks for deviations from the most common primary font declaration. Goal fit uses the configured required files as an automated proxy. Use the [review reference](REVIEW-REFERENCE.md) to interpret the score and [Website quality](WEBSITE-QUALITY.md) for standards, examples, and browser checks.

## Licence

AI Work Review is free to run on projects you own or have permission to review, including at work. BWR Studio retains redistribution rights. See the [licence](LICENSE) for details.
