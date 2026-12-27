// All stitch semantics come from a verified skill. No eval or inferred stitches.
const cap = 4096;
function count(n) {
  if (!Number.isSafeInteger(n) || n < 1 || n > cap) throw RangeError('Expected 1..4096');
  return n;
}

export function vocabulary(card) {
  const entries = card.split('\n').filter((line) => line.startsWith('{'));
  if (entries.length !== 1) throw Error('Expected one stitch table');
  const table = JSON.parse(entries[0]);
  const tokens = Object.keys(table).sort().join(',');
  if (tokens !== 'aum,dec,dis,inc,pb,sc') throw Error('Unexpected stitch vocabulary');
  for (const pair of Object.values(table)) {
    if (!Array.isArray(pair) || pair.length !== 2 || pair.some((n) => n !== 1 && n !== 2))
      throw Error('Expected two small integers');
  }
  return table;
}

export function expand(pattern, table) {
  if (typeof pattern !== 'string' || !pattern.trim() || pattern.length > 8192)
    throw Error('Expected one nonempty round of up to 8192 characters');
  const src = pattern.toLowerCase().trim();
  const token = /\s+|([1-9][0-9]*)?([a-z]+)|\(|\)x([1-9][0-9]*)/y;
  const stack = [[]];
  let offset = 0;
  function append(group, n) {
    const parent = stack.at(-1);
    if (group.length === 0 || parent.length + count(n) * group.length > cap)
      throw RangeError('Empty group or expansion over 4096 operations');
    for (let k = 0; k < n; k++) parent.push(...group);
  }
  while (offset < src.length) {
    token.lastIndex = offset;
    const match = token.exec(src);
    if (!match) throw SyntaxError('Unsupported token at offset ' + offset);
    offset = token.lastIndex;
    if (!match[0].trim()) continue;
    if (match[0] === '(') {
      if (stack.length >= 9) throw RangeError('Nesting limit is eight groups');
      stack.push([]);
    } else if (match[3]) {
      if (stack.length === 1) throw SyntaxError('Unmatched closing group');
      append(stack.pop(), Number(match[3]));
    } else {
      if (!Object.hasOwn(table, match[2])) throw SyntaxError('Unknown stitch: ' + match[2]);
      append([match[2]], Number(match[1] ?? 1));
    }
  }
  if (stack.length !== 1) throw SyntaxError('Unclosed group or missing xN');
  return stack[0];
}

export function audit({ base, target, pattern, even = false }, table) {
  count(base);
  if (!Number.isSafeInteger(target) || target < 1 || target > 2 * cap)
    throw RangeError('Invalid target');
  if (typeof even !== 'boolean') throw TypeError('even must be boolean');
  const ops = expand(pattern, table);
  let used = 0,
    planned = 0,
    crossing;
  const starts = [];
  for (const [i, op] of ops.entries()) {
    const [take, give] = table[op];
    const first = used + 1;
    used += take;
    planned += give;
    if (!crossing && used > base)
      crossing = { operation: i + 1, stitch: op, first, last: used };
    if (take === 1 && give === 2) starts.push(first);
  }
  const totals = { base, used, target, planned, delta: planned - target };
  if (crossing) return { ...totals, code: 'overdraw', crossing };
  if (used < base)
    return { ...totals, code: 'shortfall', firstUnused: used + 1, remaining: base - used };
  if (planned !== target) return { ...totals, code: 'totals' };
  if (even && starts.length >= 2) {
    const gaps = starts.map((p, i) => (starts[i + 1] ?? base + starts[0]) - p);
    const uneven = Math.max(...gaps) - Math.min(...gaps) > 1;
    return { ...totals, code: uneven ? 'spacing' : 'balanced', starts, gaps };
  }
  return { ...totals, code: 'balanced' };
}
