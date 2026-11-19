/** OX parser 20261119-clean-names. QX node naming only; no network, storage or credentials logging. */
function oxMetadataName(name) {
  return /^(?:Traffic\s+Reset\s*[:：]|Expire\s+Date\s*[:：]|(?:剩余流量|套餐到期|流量重置|到期时间|距离下次重置)\s*[:：]|\d+(?:\.\d+)?\s*(?:[KMGT]B|[KMGT]iB)\s*\|\s*\d+(?:\.\d+)?\s*(?:[KMGT]B|[KMGT]iB)\s*$)/i.test(name);
}
function oxRename(resource) {
  const source = String(resource.tag || '').trim();
  if (!source || /[,\r\n\[\]·]/.test(source)) throw Error('OX: use a unique plain resource name');
  const content = String(resource.content || '');
  const newline = content.includes('\r\n') ? '\r\n' : '\n';
  const names = new Map();
  const groups = new Map();
  let count = 0;
  function shortId(text) {
    let a = 0x811c9dc5, b = 0x9e3779b9;
    for (let i = 0; i < text.length; i++) {
      a = Math.imul(a ^ text.charCodeAt(i), 0x01000193);
      b = Math.imul(b ^ text.charCodeAt(i), 0x85ebca6b);
    }
    return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
  }
  const rows = content.split(/\r?\n/).map(line => {
    const clean = line.trim();
    if (!clean || /^(#|;|\/\/)/.test(clean)) return line;
    if (clean === '[server_local]') return line;
    if (!/^(anytls|shadowsocks|vmess|vless|trojan|http|socks5)\s*=/i.test(clean)) {
      throw Error('OX: expected QX node-only resource; other formats need separate conversion');
    }
    const fields = line.split(',');
    const slots = [];
    fields.forEach((v, i) => { if (/^\s*tag\s*=/.test(v)) slots.push(i); });
    if (slots.length !== 1) throw Error('OX: each node must have exactly one tag');
    const index = slots[0];
    let originalName = fields[index].replace(/^\s*tag\s*=\s*/, '').trim();
    if (!originalName || /[\r\n]/.test(originalName)) throw Error('OX: empty or invalid node name');
    // Identity excludes display tag and is independent of field or node ordering.
    const identity = fields.filter((_, i) => i !== index).map(v => v.trim()).sort().join(',');
    const id = shortId(identity);
    const prefix = source + ' · ';
    if (originalName.startsWith(prefix)) {
      originalName = originalName.slice(prefix.length);
      // Accept both previous 16-character identifiers and current shorter identifiers.
      for (let length = 8; length <= id.length; length++) {
        const suffix = ' [' + id.slice(0, length) + ']';
        if (originalName.endsWith(suffix)) {
          originalName = originalName.slice(0, -suffix.length);
          break;
        }
      }
    }
    // These provider rows are subscription status labels, not selectable routes.
    // Keep their text as comments; do not let quota units such as GB match a country.
    if (oxMetadataName(originalName)) return '# OX subscription status: ' + originalName;
    const base = prefix + originalName;
    if (!groups.has(base)) groups.set(base, new Map());
    groups.get(base).set(identity, id);
    return {fields, index, base, identity, id};
  });
  const output = rows.map(row => {
    if (typeof row === 'string') return row;
    const {fields, index, base, identity, id} = row;
    const group = groups.get(base);
    let name = base;
    if (group.size > 1) {
      const ids = Array.from(group.values());
      let length = 8;
      // Extend only when short IDs collide, including with an existing literal node name.
      for (; length <= id.length; length++) {
        name = base + ' [' + id.slice(0, length) + ']';
        if (!groups.has(name) && ids.filter(value => value.startsWith(id.slice(0, length))).length === 1) break;
      }
      if (length > id.length) throw Error('OX: node identifier collision; resource not changed');
    }
    if (names.has(name)) {
      if (names.get(name) !== identity) throw Error('OX: node identifier collision; resource not changed');
      return null; // Only exact duplicate connection definitions with the same name are collapsed.
    }
    names.set(name, identity);
    fields[index] = fields[index].replace(/^(\s*tag\s*=\s*)[^]*$/, (_, lead) => lead + name);
    count++;
    return fields.join(',');
  }).filter(line => line !== null).join(newline);
  if (!count) throw Error('OX: no supported nodes; resource not changed');
  // QX handles the subscription-userinfo HTTP header; it is not a $done info object.
  return {content: output};
}

if (typeof module !== 'undefined') {
  module.exports = oxRename;
  module.exports.isMetadata = oxMetadataName;
}
// Keep QX dispatch last: its $done returns the result used by script evaluation.
if (typeof $resource !== 'undefined') {
  try { $done(oxRename($resource)); }
  catch (_) { $done({error: 'OX node naming failed. Check QX node format and unique resource name; previous cache should be retained.'}); }
}
