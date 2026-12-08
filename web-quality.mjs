const wcag = 'https://www.w3.org/TR/WCAG22/';
const viewportGuide = 'https://web.dev/articles/responsive-web-design-basics';
const nativeLabelGuide = 'https://www.w3.org/WAI/tutorials/forms/labels/';

export function inspectDocumentQuality(elements, file, add) {
  const attributes = node => Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]));
  const report = (rule, severity, node, message, reference) =>
    add('quality', rule, severity, file, node?.sourceCodeLocation?.startLine ?? 1, message, { reference });
  const document = elements.find(node => node.tagName === 'html');
  if (!document || !attributes(document).lang?.trim()) {
    report('document-language', 'warning', document, 'Set the primary language on the HTML element.', `${wcag}#language-of-page`);
  }
  const viewport = elements.find(node => node.tagName === 'meta' && attributes(node).name?.toLowerCase() === 'viewport');
  if (!viewport || !attributes(viewport).content?.trim()) {
    report('viewport-meta', 'note', viewport, 'Set a viewport for mobile layouts and verify reflow at narrow widths.', viewportGuide);
  } else {
    const content = attributes(viewport).content;
    const maximum = content.match(/(?:^|[,;\s])maximum-scale\s*=\s*([\d.]+)/i);
    if (/(?:^|[,;\s])user-scalable\s*=\s*(?:no|0)(?=$|[,;\s])/i.test(content) || (maximum && Number(maximum[1]) < 2)) {
      report('viewport-zoom', 'warning', viewport, 'Remove viewport restrictions that prevent users from zooming to 200%.', `${wcag}#resize-text`);
    }
  }
  const ids = new Set();
  const labels = new Set();
  for (const node of elements) {
    const { id, for: labelFor } = attributes(node);
    if (id) ids.add(id);
    if (node.tagName === 'label' && labelFor && textContent(node).trim()) labels.add(labelFor);
  }
  for (const node of elements) {
    if (!node.sourceCodeLocation || excluded(node)) continue;
    const attrs = attributes(node);
    const ariaName = attrs['aria-label']?.trim() || attrs['aria-labelledby']?.trim().split(/\s+/).some(id => ids.has(id));
    if (node.tagName === 'iframe' && !ariaName && !attrs.title?.trim()) {
      report('iframe-name', 'warning', node, 'Give the frame an accessible name that describes its contents.', `${wcag}#name-role-value`);
    }
    const field = ['input', 'select', 'textarea'].includes(node.tagName);
    const inputType = attrs.type?.toLowerCase();
    if (!field || (node.tagName === 'input' && ['hidden', 'button', 'submit', 'reset', 'image'].includes(inputType))) continue;
    let wrappingLabel = node.parentNode;
    while (wrappingLabel && wrappingLabel.tagName !== 'label') wrappingLabel = wrappingLabel.parentNode;
    const labelFor = wrappingLabel && attributes(wrappingLabel).for;
    const wrapped = wrappingLabel && (!labelFor || labelFor === attrs.id) && textContent(wrappingLabel).trim();
    if (!ariaName && !attrs.title?.trim() && !labels.has(attrs.id) && !wrapped) {
      report('form-label', 'warning', node, 'Associate a descriptive label with this form field. A placeholder disappears as the user types.', nativeLabelGuide);
    }
  }
}

export function inspectFocusOutline(declaration, file, line, add) {
  const { parent, prop, value } = declaration;
  if (parent.type !== 'rule' || prop.toLowerCase() !== 'outline' || !/^(?:none|0(?:px|rem|em)?)$/i.test(value.trim())) return;
  if (!/:focus(?:-visible)?\s*(?:,|$)/i.test(parent.selector)) return;
  const replacement = parent.nodes.some(node => node.type === 'decl' &&
    /^(?:box-shadow|background(?:-color)?|border(?:-.+)?|text-decoration(?:-line)?)$/i.test(node.prop) &&
    !/^(?:none|0(?:px)?|transparent|inherit|initial|unset)$/i.test(node.value.trim()));
  if (!replacement) add('quality', 'focus-outline', 'note', file, line,
    'This rule removes the focus outline. Verify that a visible keyboard focus indicator remains.', { reference: `${wcag}#focus-visible` });
}

function excluded(node) {
  for (let current = node; current; current = current.parentNode) {
    if (current.attrs?.some(attr => attr.name === 'hidden' || attr.name === 'inert')) return true;
  }
  return false;
}

function textContent(node) {
  if (node.nodeName === '#text') return node.value;
  if (node.tagName === 'img') return node.attrs.find(attr => attr.name === 'alt')?.value ?? '';
  return (node.childNodes ?? []).map(textContent).join('');
}
