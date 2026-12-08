import { parse, parseFragment } from 'parse5';
import postcss from 'postcss';
import { inspectDocumentQuality, inspectFocusOutline } from './web-quality.mjs';

const copyPatterns = [
  ['generic-copy', 'wording', /\b(?:unlock your full potential|elevate your experience|game[- ]changer|seamless experience|in today[’']s fast[- ]paced world)\b/i, 'Replace generic promotion with a specific action or benefit.'],
  ['unfinished-copy', 'content', /\b(?:lorem ipsum|placeholder text|insert (?:text|copy|title) here|coming soon)\b/i, 'Check whether this copy is complete.'],
];

export function presentation(add, repeat, approvedFonts, evidence) {
  const fonts = [];
  const motion = [];
  const reduced = [];

  function inspectCopy(text, file, line) {
    const copy = text.trim().replace(/\s+/g, ' ');
    if (!/[\p{L}]{2}/u.test(copy)) return;
    evidence.add('content').add('wording');
    for (const [rule, category, pattern, message] of copyPatterns) {
      const match = copy.match(pattern);
      if (match) add(category, rule, 'note', file, line, `${message} Matched “${match[0]}”.`);
    }
    if (copy.length >= 30 && copy.split(' ').length >= 5) {
      repeat('duplicate-copy', copy.toLowerCase(), file, line);
    }
  }

  function inspectStyle(css, file, offset = 0, inline = true) {
    if (!css.trim()) return;
    let root;
    try {
      root = postcss.parse(inline ? `x{${css}}` : css, { from: file });
    } catch (error) {
      if (error.name !== 'CssSyntaxError') throw error;
      add('accuracy', 'css-syntax', 'error', file, offset + (error.line ?? 1), error.reason);
      return;
    }
    evidence.add('accuracy').add('quality');
    root.walkDecls(declaration => {
      const { value, parent } = declaration;
      const prop = declaration.prop.toLowerCase();
      const line = offset + declaration.source.start.line;
      inspectFocusOutline(declaration, file, line, add);
      if (parent.type === 'atrule' && parent.name.toLowerCase() === 'font-face') return;
      if (prop === 'font-family' || prop === 'font') {
        const family = prop === 'font-family' ? value : shorthandFamily(value);
        const primary = family && primaryFont(family);
        if (primary) {
          evidence.add('consistency');
          fonts.push({ primary, file, line });
        }
      }
      if (prop === 'transition' || prop === 'transition-property') {
        if (/\ball\b/i.test(value)) add('quality', 'transition-all', 'note', file, line, 'Specify which properties should transition.');
      }
      if (!['animation', 'animation-name', 'animation-iteration-count'].includes(prop)) return;
      const selector = !inline && parent.type === 'rule' ? parent.selector : null;
      if (/(?:^|[\s,])infinite(?=$|[\s,])/i.test(value)) {
        add('quality', 'infinite-animation', 'note', file, line, 'Review the purpose and duration of this continuous animation.');
      }
      if (['animation', 'animation-name'].includes(prop) && selector) {
        if (reducedMedia(parent) && /^none(?:\s*!important)?$/i.test(value.trim())) reduced.push({ file, selector, line });
        else if (!/^none$/i.test(value.trim())) motion.push({ file, selector, line });
      } else if (inline && ['animation', 'animation-name'].includes(prop) && !/^none$/i.test(value.trim())) {
        add('quality', 'inline-animation', 'note', file, line, 'Check that this inline animation respects reduced-motion preferences.');
      }
    });
  }

  function inspectHtml(html, file) {
    const fullPage = /<!doctype\s|<html\b/i.test(html);
    const parseHtml = fullPage ? parse : parseFragment;
    const doc = parseHtml(html, {
      sourceCodeLocationInfo: true,
      onParseError(error) {
        add('accuracy', `html-${error.code}`, 'error', file, error.startLine, `HTML parse error (${error.code}).`);
      },
    });
    evidence.add('accuracy').add('quality');
    let hasTitle = false;
    const elements = [];
    function visit(node) {
      const location = node.sourceCodeLocation;
      if (node.tagName) elements.push(node);
      const attributes = new Map(node.attrs?.map(({ name, value }) => [name, value]));
      if (node.tagName === 'title' && node.childNodes.some(child => child.value?.trim())) hasTitle = true;
      if (location && node.tagName === 'img' && !attributes.has('alt')) {
        add('quality', 'image-alt', 'warning', file, location.startLine, 'Add alternative text or an empty alt attribute for a decorative image.');
      }
      if (location?.attrs?.style) inspectStyle(attributes.get('style'), file, location.attrs.style.startLine - 1);
      for (const name of ['alt', 'title', 'placeholder', 'aria-label']) {
        if (location?.attrs?.[name]) inspectCopy(attributes.get(name), file, location.attrs[name].startLine);
      }
      if (node.tagName === 'style') {
        for (const child of node.childNodes) {
          if (child.value && child.sourceCodeLocation) inspectStyle(child.value, file, child.sourceCodeLocation.startLine - 1, false);
        }
        return;
      }
      if (['script', 'template', 'pre', 'code'].includes(node.tagName)) return;
      if (node.nodeName === '#text' && location) {
        const leading = html.slice(location.startOffset, location.endOffset).match(/^\s*/)[0];
        const lineOffset = leading.split(/\r\n|\r|\n/).length - 1;
        inspectCopy(node.value, file, location.startLine + lineOffset);
      }
      for (const child of node.childNodes ?? []) visit(child);
    }
    visit(doc);
    if (fullPage) {
      evidence.add('content');
      if (!hasTitle) add('content', 'page-title', 'warning', file, 1, 'Give the page a descriptive title.');
      inspectDocumentQuality(elements, file, add);
    }
  }

  function inspectMarkdown(text, file) {
    let fence;
    for (const [index, line] of text.split(/\r?\n/).entries()) {
      const marker = line.match(/^\s{0,3}(`{3,}|~{3,})(.*)$/);
      if (marker && !fence) fence = marker[1];
      else if (marker && marker[1][0] === fence?.[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = undefined;
      else if (!fence && !/^ {4}|^\t/.test(line)) {
        inspectCopy(line.replace(/`[^`]*`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1'), file, index + 1);
      }
    }
  }

  function finish() {
    const counts = new Map();
    for (const { primary } of fonts) counts.set(primary, (counts.get(primary) ?? 0) + 1);
    const dominant = [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a) || a.localeCompare(b))[0];
    const allowed = approvedFonts.length ? approvedFonts : [dominant];
    for (const { primary, file, line } of fonts) {
      if (!allowed.includes(primary)) add('consistency', 'font-family', 'note', file, line,
        `Review “${primary}”. Expected primary font${allowed.length > 1 ? 's' : ''} ${allowed.join(', ')}.`);
    }
    for (const { file, selector, line } of motion) {
      if (!reduced.some(entry => entry.file === file && entry.selector === selector && entry.line >= line)) {
        add('quality', 'reduced-motion', 'note', file, line, `Check the reduced-motion override for ${selector}.`);
      }
    }
  }
  return { inspectCopy, inspectStyle, inspectHtml, inspectMarkdown, finish };
}

export function primaryFont(value) {
  const token = value.match(/^\s*var\(\s*(--[^\s,)]+).*\)/i);
  if (token) return `var(${token[1]})`;
  const primary = value.match(/^\s*(?:"[^"]+"|'[^']+'|[^,]+)/)?.[0].trim().toLowerCase();
  if (['inherit', 'initial', 'unset', 'revert', 'revert-layer'].includes(primary)) return undefined;
  return primary?.replace(/^['"]|['"]$/g, '');
}

function shorthandFamily(value) {
  return value.match(/(?:^|\s)(?:[\d.]+(?:px|rem|em|pt|vw|%)|(?:xx?-|xxx-)?(?:small|large)|medium)(?:\s*\/\s*[^\s]+)?\s+(.+)$/i)?.[1];
}

function reducedMedia(node) {
  for (let parent = node; parent; parent = parent.parent) {
    if (parent.type === 'atrule' && parent.name === 'media' && /\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/i.test(parent.params)) return true;
  }
  return false;
}
