# Sample report

AI Work Review scanned a small warehouse inventory example. The first pass found three issues across the HTML, CSS, and TypeScript.

| Pass | Score | What changed |
| --- | --- | --- |
| Baseline | 9.3/10 | Three findings. |
| After `--fix` | 9.6/10 | Removed an unused `const` and rescanned. |
| After manual fixes | 10/10 | Added a field label, used the configured font, and reran the review. |

| Location | Finding | Resolution |
| --- | --- | --- |
| `index.html:8` | The product code field had a placeholder and lacked an associated label. | Added a visible label. |
| `stock.ts:2` | The `sampleCount` declaration was unused. | Removed automatically with `--fix`. |
| `site.css:2` | The heading used Poppins while the project specified Inter. | Used the site's body font for the heading. |

The final automated pass reported zero findings. The score reflects the checks available to the source scan. Use the [website quality reference](WEBSITE-QUALITY.md) to verify the experience in a browser.
