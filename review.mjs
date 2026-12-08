#!/usr/bin/env node
import { randomUUID } from 'node:crypto';
import { readFile, readdir, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import ignore from 'ignore';
import { inspectCode } from './code.mjs';
import { presentation, primaryFont } from './presentation.mjs';

const categories = {
  consistency: 'Consistency', accuracy: 'Accuracy', content: 'Content', repetition: 'Repetition',
  unusedCode: 'Unused code', quality: 'Quality', wording: 'Wording', overview: 'Fit to project goal',
};
const sourceType = {
  code: /\.[cm]?[jt]sx?$/i, markup: /\.html?$/i, styles: /\.css$/i, documentation: /\.md$/i,
};
const weight = { error: 3, warning: 2, note: 1 };
const defaultIgnore = ['.git/', 'node_modules/', 'vendor/', 'dist/', 'build/', 'coverage/', '.next/',
  '.nuxt/', '.svelte-kit/', '.turbo/', '*.min.js', '*.min.css', 'review-report.json'];
const maxBytes = 1024 * 1024;

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    help: { type: 'boolean', short: 'h' }, json: { type: 'boolean' }, fix: { type: 'boolean' },
    'max-passes': { type: 'string', default: '5' }, 'fail-under': { type: 'string' },
  } });
  if (values.help) {
    process.stdout.write(`Usage: ai-work-review [directory] [--fix] [--max-passes N] [--json] [--fail-under SCORE]\n\n` +
      `Without --fix, review is read-only. --max-passes includes the baseline and final scan.\n`);
    return;
  }
  if (positionals.length > 1) throw new Error('Choose one project directory.');
  const maxPasses = Number(values['max-passes']);
  const threshold = values['fail-under'] === undefined ? undefined : Number(values['fail-under']);
  if (!/^\d+$/.test(values['max-passes']) || maxPasses < 2 || maxPasses > 20) throw new Error('--max-passes must be an integer from 2 to 20.');
  if (threshold !== undefined && (!values['fail-under'].trim() || !Number.isFinite(threshold) || threshold < 0 || threshold > 10)) {
    throw new Error('--fail-under must be a number from 0 to 10.');
  }
  const root = await realpath(resolve(positionals[0] ?? '.'));
  const config = await loadConfig(root);
  const ignored = ignore().add(defaultIgnore).add(await optionalFile(join(root, '.gitignore'))).add(config.ignore);
  const report = { schemaVersion: 1, root, goal: config.goal, passes: [], changes: [], stop: null };
  for (let number = 1; number <= maxPasses; number++) {
    const { result, edits, files } = await scan(root, ignored, config);
    report.passes.push({ number, ...result });
    if (result.overall === 10) report.stop = 'target-met';
    else if (!values.fix) report.stop = 'review-only';
    else if (!edits.length) report.stop = 'manual-review';
    else if (number === maxPasses) report.stop = 'pass-limit';
    if (report.stop) break;
    report.changes.push(...await applyEdits(root, files, edits, number));
  }
  process.stdout.write(values.json ? `${JSON.stringify(report, null, 2)}\n` : format(report));
  if (threshold !== undefined && report.passes.at(-1).overall < threshold) process.exitCode = 1;
}

async function loadConfig(root) {
  const raw = await optionalFile(join(root, '.review.json'));
  const config = raw === '' ? {} : JSON.parse(raw);
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('.review.json must be a JSON object.');
  for (const key of Object.keys(config)) {
    if (!['goal', 'fonts', 'requiredFiles', 'ignore'].includes(key)) throw new Error(`Unrecognized .review.json field: ${key}`);
  }
  const { goal = '', fonts = [], requiredFiles = [], ignore: patterns = [] } = config;
  if (typeof goal !== 'string') throw new Error('.review.json goal must be a string.');
  for (const [name, entries] of Object.entries({ fonts, requiredFiles, ignore: patterns })) {
    if (!Array.isArray(entries) || entries.some(item => typeof item !== 'string' || !item.trim())) {
      throw new Error(`.review.json ${name} must be an array of nonempty strings.`);
    }
  }
  const required = requiredFiles.map(file => file.replaceAll('\\', '/').replace(/^\.\//, ''));
  if (required.some(file => file.includes(':') || file.split('/').some(part => !part || part === '..' || part === '.'))) {
    throw new Error('.review.json requiredFiles must contain project-relative file paths.');
  }
  return { goal: goal.trim() || null, fonts: fonts.map(primaryFont).filter(Boolean), requiredFiles: [...new Set(required)], ignore: patterns };
}

async function optionalFile(path) {
  try {
    return (await readFile(path, 'utf8')).replace(/^\uFEFF/, '');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return '';
  }
}

async function scan(root, ignored, config) {
  const files = new Map();
  const available = new Set();
  const findings = [];
  const matches = new Map();
  const evidence = new Set();
  const inventory = Object.fromEntries(Object.keys(sourceType).map(group => [group, []]));
  const add = (category, rule, severity, file, line, message, extra = {}) => {
    findings.push({ category, rule, severity, file, line, message, ...extra });
  };
  const repeat = (rule, signature, file, line) => {
    evidence.add('repetition');
    const key = `${rule}\0${signature}`;
    const previous = matches.get(key);
    if (!previous) matches.set(key, { file, line });
    else add('repetition', rule, 'note', file, line,
      rule === 'duplicate-copy' ? 'Repeated copy.' : 'Repeated function body.', { related: previous });
  };
  async function walk(directory = '') {
    const entries = await readdir(join(root, directory), { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name, 'en'));
    for (const entry of entries) {
      const file = directory ? `${directory}/${entry.name}` : entry.name;
      if (ignored.ignores(entry.isDirectory() ? `${file}/` : file)) continue;
      if (entry.isDirectory()) await walk(file);
      if (!entry.isFile()) continue;
      available.add(file);
      const group = Object.keys(sourceType).find(type => sourceType[type].test(file));
      if (!group) continue;
      const path = join(root, file);
      const metadata = await stat(path);
      if (metadata.size > maxBytes) {
        add('overview', 'file-skipped', 'warning', file, null, 'File exceeds the 1 MiB scan limit.');
        continue;
      }
      const bytes = await readFile(path);
      let text;
      try {
        text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
      } catch {
        add('overview', 'file-skipped', 'warning', file, null, 'File is outside the review’s UTF-8 coverage.');
        continue;
      }
      files.set(file, { text, mode: metadata.mode });
      inventory[group].push(file);
    }
  }
  await walk();
  const ui = presentation(add, repeat, config.fonts, evidence);
  for (const file of inventory.markup) ui.inspectHtml(files.get(file).text, file);
  for (const file of inventory.styles) ui.inspectStyle(files.get(file).text, file, 0, false);
  for (const file of inventory.documentation) ui.inspectMarkdown(files.get(file).text, file);
  const code = inventory.code.filter(file => !/\.d\.[cm]?ts$/i.test(file));
  if (code.length) evidence.add('accuracy').add('unusedCode').add('repetition');
  const edits = inspectCode(root, code, file => files.get(file).text, add, ui.inspectCopy, ui.inspectStyle, repeat);
  ui.finish();
  if (config.goal && config.requiredFiles.length) evidence.add('overview');
  for (const file of config.requiredFiles) {
    if (!available.has(file)) add('overview', 'required-file', 'error', file, null, `Expected project file ${file} is missing from the inventory.`);
  }
  if (!files.size) add('overview', 'no-input', 'error', null, null, 'No supported source files were found.');
  findings.sort((a, b) => (weight[b.severity] - weight[a.severity]) || (a.file ?? '').localeCompare(b.file ?? '', 'en')
    || (a.line ?? 0) - (b.line ?? 0) || a.rule.localeCompare(b.rule, 'en'));
  const scores = Object.fromEntries(Object.keys(categories).map(category => {
    const relevant = findings.filter(finding => finding.category === category);
    if (!evidence.has(category) && !relevant.length) return [category, null];
    return [category, Math.max(0, 10 - relevant.reduce((sum, finding) => sum + weight[finding.severity], 0))];
  }));
  const overall = Math.floor(Object.values(scores).reduce((sum, score) => sum + (score ?? 0), 0) * 10 / Object.keys(scores).length) / 10;
  return { result: { overall, scores, inventory, findings }, edits, files };
}

async function applyEdits(root, files, edits, pass) {
  const changes = [];
  for (const [file, entries] of Map.groupBy(edits, edit => edit.file)) {
    const path = join(root, file);
    const original = files.get(file);
    const bytes = Buffer.from(original.text, 'utf8');
    const temp = join(dirname(path), `.${basename(path)}.${randomUUID()}.tmp`);
    const replacement = entries.sort((a, b) => b.start - a.start).reduce(
      (text, edit) => text.slice(0, edit.start) + text.slice(edit.end), original.text);
    try {
      await writeFile(temp, replacement, { encoding: 'utf8', mode: original.mode, flag: 'wx' });
      if (await realpath(path) !== path || !(await readFile(path)).equals(bytes)) {
        throw new Error(`File changed during review: ${file}. Run the review again.`);
      }
      await rename(temp, path);
    } finally {
      await rm(temp, { force: true });
    }
    for (const { line, name } of entries) changes.push({ pass, file, line, name });
  }
  return changes;
}

function format(report) {
  const latest = report.passes.at(-1);
  const lines = [`Project review — ${report.root}`];
  if (report.goal) lines.push(`Goal — ${report.goal}`);
  for (const pass of report.passes) {
    lines.push('', `Pass ${pass.number} — ${pass.overall}/10 (${pass.findings.length} findings)`);
    for (const [key, score] of Object.entries(pass.scores)) lines.push(`  ${categories[key]}  ${score === null ? 'unscored' : `${score}/10`}`);
  }
  lines.push('', 'Files reviewed');
  for (const [group, files] of Object.entries(latest.inventory)) lines.push(`  ${group}  ${files.length}`);
  if (report.changes.length) lines.push('', ...report.changes.map(change => `Removed ${change.name} at ${change.file}:${change.line} (pass ${change.pass})`));
  for (const [category, label] of Object.entries(categories)) {
    const findings = latest.findings.filter(finding => finding.category === category);
    if (!findings.length) continue;
    lines.push('', label);
    for (const finding of findings) {
      const location = [finding.file, finding.line].filter(Boolean).join(':');
      const related = finding.related ? ` See ${finding.related.file}:${finding.related.line}.` : '';
      lines.push(`  ${[location, finding.severity, finding.message].filter(Boolean).join('  ')}${related}`);
    }
  }
  const statuses = {
    'target-met': 'All automated criteria scored 10/10.', 'review-only': 'Read-only review complete.',
    'manual-review': 'Automatic edits complete. Remaining findings or unscored criteria need review.',
    'pass-limit': 'Pass limit reached. Remaining findings are listed above.',
  };
  lines.push('', statuses[report.stop]);
  return `${lines.join('\n')}\n`;
}

main().catch(error => {
  process.stderr.write(`Review failed — ${error.message}\n`);
  process.exitCode = 2;
});
