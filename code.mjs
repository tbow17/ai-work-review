import { resolve } from 'node:path';
import ts from 'typescript';

const unusedCodes = new Set([6133, 6138, 6192, 6196, 6198]);
const literals = new Set([
  ts.SyntaxKind.StringLiteral, ts.SyntaxKind.NumericLiteral, ts.SyntaxKind.BigIntLiteral,
  ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword, ts.SyntaxKind.NullKeyword,
  ts.SyntaxKind.NoSubstitutionTemplateLiteral,
]);

export function inspectCode(root, files, read, add, inspectCopy, inspectStyle, repeat) {
  const sources = files.filter(file => /\.[cm]?[jt]sx?$/i.test(file) && !/\.d\.[cm]?ts$/i.test(file));
  if (!sources.length) return [];
  const paths = new Map(sources.map(file => [key(resolve(root, file)), file]));
  const cwd = resolve(root);
  const defaults = {
    target: ts.ScriptTarget.ES2024, module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler, jsx: ts.JsxEmit.Preserve,
  };
  const configs = ['tsconfig.json', 'jsconfig.json'].map(file => resolve(root, file));
  const config = configs.find(ts.sys.fileExists);
  const configErrors = [];
  let options = defaults;
  if (config) {
    const loaded = ts.readConfigFile(config, ts.sys.readFile);
    if (loaded.error) configErrors.push(loaded.error);
    else {
      const parsed = ts.parseJsonConfigFileContent(loaded.config, ts.sys, cwd, {}, config);
      options = { ...defaults, ...parsed.options };
      configErrors.push(...parsed.errors);
    }
  }
  options = { ...options, allowJs: true, checkJs: true, noCheck: false, noEmit: true, skipLibCheck: true,
    noUnusedLocals: true, noUnusedParameters: true, incremental: false, composite: false };
  if (options.module === ts.ModuleKind.CommonJS && options.moduleResolution === ts.ModuleResolutionKind.Bundler) {
    options.moduleResolution = ts.ModuleResolutionKind.Node10;
  }
  if (options.module === ts.ModuleKind.NodeNext || options.module === ts.ModuleKind.Node16) {
    if (options.moduleResolution === ts.ModuleResolutionKind.Bundler) {
      options.moduleResolution = options.module === ts.ModuleKind.NodeNext
        ? ts.ModuleResolutionKind.NodeNext : ts.ModuleResolutionKind.Node16;
    }
  }
  const roots = sources.map(file => resolve(root, file));
  const host = ts.createCompilerHost(options);
  const originalRead = host.readFile;
  host.getCurrentDirectory = () => cwd;
  host.readFile = file => paths.has(key(file)) ? read(paths.get(key(file))) : originalRead(file);
  const program = ts.createProgram(roots, options, host);
  const edits = [];
  const globalErrors = [...configErrors, ...program.getOptionsDiagnostics()];
  for (const error of globalErrors) {
    add('accuracy', `compiler-${error.code}`, 'error', config ? config.split(/[\\/]/).pop() : null, null,
      ts.flattenDiagnosticMessageText(error.messageText, ' '));
  }
  for (const path of roots) {
    const source = program.getSourceFile(path);
    const file = paths.get(key(path));
    if (!source) continue;
    const syntax = program.getSyntacticDiagnostics(source);
    const diagnostics = [...syntax, ...program.getSemanticDiagnostics(source)];
    const canEdit = !globalErrors.length && diagnostics.every(diagnostic =>
      diagnostic.category !== ts.DiagnosticCategory.Error || unusedCodes.has(diagnostic.code));
    const candidates = new Map();
    let dynamic = false;
    const line = position => source.getLineAndCharacterOfPosition(position).line + 1;
    function visit(node) {
      if ((ts.isIdentifier(node) && node.text === 'eval') || ts.isWithStatement(node)) dynamic = true;
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
        candidates.set(node.name.getStart(source), node);
      }
      if (ts.isJsxText(node)) {
        const raw = node.getFullText(source);
        const firstCharacter = raw.search(/\S/);
        if (firstCharacter >= 0) inspectCopy(raw, file, line(node.getFullStart() + firstCharacter));
      }
      if (ts.isJsxAttribute(node) && ts.isIdentifier(node.name) && node.initializer) {
        const name = node.name.text;
        if (['alt', 'title', 'placeholder', 'aria-label'].includes(name) && ts.isStringLiteral(node.initializer)) {
          inspectCopy(node.initializer.text, file, line(node.getStart(source)));
        }
        const expression = ts.isJsxExpression(node.initializer) && node.initializer.expression;
        if (name === 'style' && expression && ts.isObjectLiteralExpression(expression)) {
          for (const property of expression.properties) {
            if (ts.isPropertyAssignment(property) && ts.isIdentifier(property.name) && ts.isStringLiteral(property.initializer)) {
              const css = property.name.text.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);
              inspectStyle(`${css}: ${property.initializer.text}`, file, line(property.getStart(source)) - 1);
            }
          }
        }
      }
      if (ts.isBlock(node) && ts.isFunctionLike(node.parent) && !syntax.length) {
        const tokens = [];
        function collect(part) {
          const children = part.getChildren(source);
          if (children.length) children.forEach(collect);
          else if (part.kind !== ts.SyntaxKind.SyntaxList && part.getWidth(source)) tokens.push(part.getText(source));
        }
        if (node.getWidth(source) >= 70) {
          collect(node);
          if (tokens.length >= 24) repeat('duplicate-code', JSON.stringify(tokens), file, line(node.getStart(source)));
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
    const seen = new Set();
    for (const diagnostic of diagnostics) {
      const { start, code } = diagnostic;
      const unused = unusedCodes.has(code);
      if (!unused && diagnostic.category !== ts.DiagnosticCategory.Error) continue;
      const identifier = `${code}:${start}`;
      if (seen.has(identifier)) continue;
      seen.add(identifier);
      let change;
      if (unused && code === 6133 && !dynamic && canEdit && candidates.has(start)) {
        change = removable(source, candidates.get(start), line(start));
        if (change) edits.push({ file, ...change });
      }
      add(unused ? 'unusedCode' : 'accuracy', `${unused ? 'unused' : 'compiler'}-${code}`, unused ? 'warning' : 'error',
        file, start === undefined ? null : line(start), ts.flattenDiagnosticMessageText(diagnostic.messageText, ' '),
        change ? { fixable: true } : {});
    }
  }
  return edits;
}

function key(file) {
  const normalized = resolve(file);
  return ts.sys.useCaseSensitiveFileNames ? normalized : normalized.toLowerCase();
}

function removable(source, declaration, line) {
  const list = declaration.parent;
  const statement = list.parent;
  if (!ts.isVariableStatement(statement) || !ts.isBlock(statement.parent) || !(list.flags & ts.NodeFlags.Const)
      || statement.modifiers?.length || list.declarations.length !== 1 || !declaration.initializer
      || !literals.has(declaration.initializer.kind)) return;
  const statements = statement.parent.statements;
  const index = statements.indexOf(statement);
  const next = statements[index + 1];
  const previous = statements[index - 1];
  const { text } = source;
  if (previous && text[previous.end - 1] !== ';') return;
  if (next && ts.isExpressionStatement(next) && ts.isStringLiteral(next.expression)) return;
  const start = source.getLineStarts()[line - 1];
  const end = source.getLineStarts()[line] ?? text.length;
  const syntaxStart = statement.getStart(source);
  if (statement.end > end || /\S/.test(text.slice(start, syntaxStart)) || /\S/.test(text.slice(statement.end, end))) return;
  const trivia = text.slice(statement.getFullStart(), syntaxStart);
  const statementText = text.slice(syntaxStart, statement.end);
  if (/\/\/|\/\*/.test(trivia) || /\/\/|\/\*/.test(statementText)) return;
  return { start, end, line, name: declaration.name.text };
}
