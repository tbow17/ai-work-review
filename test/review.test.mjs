import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../review.mjs', import.meta.url));

async function fixture(t, files) {
  const root = await mkdtemp(join(tmpdir(), 'work-review-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const [name, source] of Object.entries(files)) await writeFile(join(root, name), source);
  return root;
}

function run(root, ...flags) {
  return spawnSync(process.execPath, [cli, root, '--json', ...flags], { encoding: 'utf8' });
}

test('reports all eight scores and groups source-located findings', async t => {
  const root = await fixture(t, {
    'index.html': '<!doctype html><html lang="en"><title>Project</title><p>\n  Unlock your full potential</p></html>',
    'site.css': 'body { font-family: Inter; }\nh1 { font-family: Poppins; animation: pulse 1s infinite; }',
    'index.ts': 'export const count: number = "wrong";\n',
    'README.md': '# Inventory\n\nTrack stock levels for the warehouse.\n',
    '.review.json': JSON.stringify({ goal: 'Track stock', fonts: ['Inter'], requiredFiles: ['index.html', 'search.ts'] }),
  });
  const result = run(root);
  assert.equal(result.status, 0, result.stderr);
  const { passes: [pass] } = JSON.parse(result.stdout);
  const byRule = Object.fromEntries(pass.findings.map(finding => [finding.rule, finding]));
  assert.equal(Object.keys(pass.scores).length, 8);
  assert.equal(byRule['font-family'].line, 2);
  assert.equal(byRule['infinite-animation'].line, 2);
  assert.equal(byRule['generic-copy'].file, 'index.html');
  assert.equal(byRule['generic-copy'].line, 2);
  assert.equal(byRule['compiler-2322'].line, 1);
  assert.match(byRule['required-file'].message, /search.ts/);
  assert.equal(run(root, '--fail-under', '10').status, 1);
});

test('fix removes only standalone unused literal declarations and rescans to a stable result', async t => {
  const code = [
    'export function count() {',
    '  const unused = 42;',
    '  const effect = console.log("runs");',
    '  // Keep this explanation with the declaration.',
    '  const documented = "temporary";',
    '  return 3;',
    '}',
    '',
  ].join('\r\n');
  const root = await fixture(t, { 'count.ts': code });
  assert.equal(run(root).status, 0);
  assert.equal(await readFile(join(root, 'count.ts'), 'utf8'), code);
  const result = run(root, '--fix');
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.passes.length, 2);
  assert.equal(report.changes.length, 1);
  assert.ok(report.passes[1].scores.unusedCode > report.passes[0].scores.unusedCode);
  assert.equal(report.stop, 'manual-review');
  assert.equal(await readFile(join(root, 'count.ts'), 'utf8'), code.replace('  const unused = 42;\r\n', ''));
  assert.deepEqual(JSON.parse(run(root, '--fix').stdout).changes, []);
});

test('reports repeated JSX copy and function bodies and leaves dynamic scope alone', async t => {
  const block = '{ const factors = [1, 2, 3]; return factors.map(value => value * value).filter(value => value > 1); }';
  const root = await fixture(t, {
    'index.tsx': `export const First = () => <p>Choose the reports you want to export</p>;
export const Second = () => <p>Choose the reports you want to export</p>;
export function one() ${block}
export function two() ${block}
export function dynamic() {
  const lookedUp = 42;
  return eval('lookedUp');
}
`,
  });
  const result = run(root, '--fix');
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.deepEqual(report.changes, []);
  assert.ok(report.passes[0].findings.some(({ rule }) => rule === 'duplicate-code'));
  assert.ok(report.passes[0].findings.some(({ rule }) => rule === 'duplicate-copy'));
});

test('compares the baseline with a fully covered project after fixing it', async t => {
  const code = 'export function count() {\n  const unused = 42;\n  return 3;\n}\n';
  const root = await fixture(t, {
    'count.ts': code,
    'inventory.html': '<!doctype html><html lang="en"><title>Warehouse inventory</title><meta name="viewport" content="width=device-width, initial-scale=1"><p>See current stock levels by warehouse location.</p></html>',
    'inventory.css': 'body { font: 1rem/1.5 Inter, sans-serif; }\n.card { animation: enter 200ms; }\n@media (prefers-reduced-motion: reduce) { .card { animation: none; } }',
    'README.md': '# Stock by location\n\nChoose a warehouse to view the items it holds.\n',
    '.review.json': JSON.stringify({ goal: 'View stock by warehouse', fonts: ['Inter'], requiredFiles: ['count.ts', 'inventory.html'] }),
    '.gitignore': 'generated.ts\n',
    'generated.ts': 'export const bad: number = "broken";\n',
  });
  const result = run(root, '--fix', '--max-passes', '2', '--fail-under', '10');
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const report = JSON.parse(result.stdout);
  assert.equal(report.stop, 'target-met');
  assert.equal(report.passes[0].overall, 9.7);
  assert.equal(report.passes[1].overall, 10);
  assert.deepEqual(report.passes[1].findings, []);
  assert.deepEqual(report.passes[1].inventory.code, ['count.ts']);
  assert.equal(await readFile(join(root, 'count.ts'), 'utf8'), code.replace('  const unused = 42;\n', ''));
});

test('keeps declarations that prevent statement joining or a new directive prologue', async t => {
  const code = `export function values() {
  const preserveDirectiveBoundary = 1;
  'use strict';
  const list = [1, 2, 3]
  const preserveStatementBoundary = 1;
  [1].forEach(item => list.push(item));
  return list;
}
`;
  const root = await fixture(t, { 'index.ts': code });
  const result = run(root, '--fix');
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.passes[0].findings.filter(({ category }) => category === 'unusedCode').length, 2);
  assert.deepEqual(report.changes, []);
  assert.equal(await readFile(join(root, 'index.ts'), 'utf8'), code);
});

test('reports standards-based findings and accepts equivalent static form labels', async t => {
  const root = await fixture(t, {
    'index.html': `<!doctype html><html>
<title>Search inventory</title>
<meta name="viewport" content="width=device-width, user-scalable=no">
<input placeholder="Keyword">
<label for="size">Size</label><select id="size"><option>Medium</option></select>
<label>In stock <input type="checkbox"></label>
<p id="color-label">Color</p><input aria-labelledby="color-label">
<input type="hidden" name="ref"><input hidden>
<iframe src="about:blank"></iframe>
<iframe src="about:blank" title="Location map"></iframe>
`,
    'site.css': 'a:focus-visible { outline: none; }\nbutton:focus-visible { outline: none; box-shadow: 0 0 0 2px blue; }',
    'details.html': '<!doctype html><html lang="en"><title>Inventory details</title>',
  });
  const result = run(root);
  assert.equal(result.status, 0, result.stderr);
  const { findings } = JSON.parse(result.stdout).passes[0];
  const byRule = new Map(findings.map(finding => [finding.rule, finding]));
  for (const [rule, line] of [
    ['document-language', 1], ['viewport-zoom', 3], ['form-label', 4], ['iframe-name', 9], ['focus-outline', 1],
  ]) {
    assert.equal(byRule.get(rule)?.line, line, String(rule));
    assert.match(byRule.get(rule).reference, /^https:\/\//);
  }
  assert.equal(byRule.get('viewport-meta')?.file, 'details.html');
  assert.equal(findings.length, 6);
});
