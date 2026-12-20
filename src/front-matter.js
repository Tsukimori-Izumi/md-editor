/* Front matter parsing and document/marp mode detection */

export function parseFrontMatter(src) {
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { fm: {}, body: src, raw: '' };
  const fm = {};
  m[1].split(/\r?\n/).forEach((line) => {
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (kv) fm[kv[1]] = kv[2].trim();
  });
  return { fm, body: src.slice(m[0].length), raw: m[1] };
}

export function setFmValue(src, key, value) {
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) {
    return `---\nmarp: true\n${key}: ${value}\n---\n\n` + src;
  }
  let inner = m[1];
  const re = new RegExp('^' + key + ':.*$', 'm');
  if (re.test(inner)) inner = inner.replace(re, `${key}: ${value}`);
  else inner = inner + `\n${key}: ${value}`;
  return `---\n${inner}\n---\n` + src.slice(m[0].length);
}

export function effectiveMode(doc) {
  if (!doc) return 'document';
  if (doc.mode_override === 'document' || doc.mode_override === 'marp') return doc.mode_override;
  const { fm } = parseFrontMatter(doc.body);
  return fm.marp === 'true' ? 'marp' : 'document';
}
