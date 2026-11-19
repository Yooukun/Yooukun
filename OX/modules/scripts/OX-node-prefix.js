/** QX node naming only. Local parser; no network, storage or credentials logging. */
function oxMetadataName(name) {
  return /^(?:Traffic\s+Reset\s*[:：]|Expire\s+Date\s*[:：]|(?:剩余流量|套餐到期|流量重置|到期时间|距离下次重置)\s*[:：]|\d+(?:\.\d+)?\s*(?:[KMGT]B|[KMGT]iB)\s*\|\s*\d+(?:\.\d+)?\s*(?:[KMGT]B|[KMGT]iB)\s*$)/i.test(name);
}
function oxRename(resource) {
  const source = String(resource.tag || '').trim();
  if (!source || /[,\r\n\[\]·]/.test(source)) throw Error('OX: use a unique plain resource name');
  const content = String(resource.content || '');
  const newline = content.includes('\r\n') ? '\r\n' : '\n';
  const names = new Map();
  let count = 0;
  function shortId(text) {
    let a = 0x811c9dc5, b = 0x9e3779b9;
    for (let i = 0; i < text.length; i++) {
      a = Math.imul(a ^ text.charCodeAt(i), 0x01000193);
      b = Math.imul(b ^ text.charCodeAt(i), 0x85ebca6b);
    }
    return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
  }
  const output = content.split(/\r?\n/).map(line => {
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
    const suffix = ' [' + id + ']';
    if (originalName.startsWith(prefix)) {
      originalName = originalName.slice(prefix.length);
      if (originalName.endsWith(suffix)) originalName = originalName.slice(0, -suffix.length);
    }
    // These provider rows are subscription status labels, not selectable routes.
    // Keep their text as comments; do not let quota units such as GB match a country.
    if (oxMetadataName(originalName)) return '# OX subscription status: ' + originalName;
    const name = prefix + originalName + suffix;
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
  const result = {content: output};
  if (resource.info !== undefined) result.info = resource.info;
  return result;
}

if (typeof $resource !== 'undefined') {
  try { $done(oxRename($resource)); }
  catch (_) { $done({error: 'OX node naming failed. Check QX node format and unique resource name; previous cache should be retained.'}); }
}
if (typeof module !== 'undefined') {
  module.exports = oxRename;
  module.exports.isMetadata = oxMetadataName;
}
