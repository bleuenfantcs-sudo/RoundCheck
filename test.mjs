import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { audit, expand, vocabulary } from './audit.mjs';

const table = vocabulary(
  readFileSync(new URL('./skills/operations/SKILL.md', import.meta.url), 'utf8'),
);
const run = (pattern, base, target, even = false) =>
  audit({ base, target, pattern, even }, table);

test('an advertised 18 can leave one stitch unused, overshoot or balance', () => {
  const a = run('4pb 7aum', 12, 18);
  const b = run('10sc 4inc', 12, 18);
  const c = run('(sc inc)x6', 12, 18);
  assert.deepEqual(
    [a, b, c].map((r) => r.planned),
    [18, 18, 18],
  );
  assert.deepEqual(
    [a, b, c].map((r) => r.code),
    ['shortfall', 'overdraw', 'balanced'],
  );
  assert.equal(a.firstUnused, 12);
  assert.deepEqual(b.crossing, { operation: 13, stitch: 'inc', first: 13, last: 13 });
});

test('a decrease can straddle the seam, even when the output count looks right', () => {
  assert.deepEqual(run('11sc dec', 12, 12).crossing, {
    operation: 12,
    stitch: 'dec',
    first: 12,
    last: 13,
  });
  assert.equal(run('6dis', 12, 6).code, 'balanced');
  assert.equal(run('6dis', 12, 7).delta, -1);
  assert.equal(run('6dis', 12, 7).code, 'totals');
});

test('a spacing constraint is opt-in and includes the return across the marker', () => {
  const pattern = '(aum 2pb)x3 3pb';
  assert.equal(run(pattern, 12, 15).code, 'balanced');
  assert.deepEqual(run(pattern, 12, 15, true).gaps, [3, 3, 6]);
  assert.equal(run(pattern, 12, 15, true).code, 'spacing');
  assert.equal(run('inc 2sc inc 2sc inc 3sc', 10, 13, true).code, 'balanced');
  assert.deepEqual(run('inc dec inc dec', 6, 6, true).gaps, [3, 3]);
});

test('rotating the marker preserves circular spacing classification', () => {
  const ops = expand('inc 2sc inc 2sc inc 5sc', table);
  for (let i = 0; i < 12; i++) {
    const result = run(ops.join(' '), 12, 15, true);
    assert.deepEqual([...result.gaps].sort(), [3, 3, 6]);
    assert.equal(result.code, 'spacing');
    ops.push(ops.shift());
  }
});

test('English and Spanish notation agree across nested repeats', () => {
  assert.deepEqual(
    run('((PB AUM)x2 DIS)x3', 18, 21, true),
    run('(sc inc sc inc dec)x3', 18, 21, true),
  );
});

test('reject unsupported, ambiguous and oversized inputs before issuing advice', () => {
  for (const bad of [
    '',
    '   ',
    '1 dc',
    '0inc',
    '00pb',
    '(sc inc)',
    '(inc)x0',
    '()x8',
    'sc)x2',
    '(sc)x999999',
    '((sc)x64)x65',
    '3sc,inc',
    'sc / inc',
    '1.5sc',
    'inc?',
    'ch',
    'slst',
    '('.repeat(9) + 'pb' + ')x1'.repeat(9),
  ])
    assert.throws(() => expand(bad, table), bad);
  for (const bad of [0, NaN, 3.5, 4097, Infinity, -1]) assert.throws(() => run('sc', bad, 1));
  assert.throws(() => run('sc', 1, 0));
  assert.throws(() => run('sc', 1, 1, 'false'));
  assert.equal(expand('(64sc)x64', table).length, 4096);
  assert.throws(() => vocabulary('No table'));
  assert.throws(() => vocabulary('{"pb":[1,1]}'));
});

test('independent base and output ledgers for every sequence of 1–7 operations', () => {
  // Construct actual slots rather than consulting the pack or its encoded pairs.
  let checked = 0;
  function visit(ops) {
    if (ops.length) {
      const old = ops.flatMap((op) => (op === 'dec' ? ['a', 'b'] : ['a']));
      const made = ops.flatMap((op) => (op === 'inc' ? ['x', 'y'] : ['x']));
      const text = ops.join(' ');
      const good = run(text, old.length, made.length);
      assert.equal(good.code, 'balanced');
      assert.equal(good.used, old.length);
      assert.equal(good.planned, made.length);
      assert.equal(run(text, old.length + 1, made.length).code, 'shortfall');
      if (old.length > 1) assert.equal(run(text, old.length - 1, made.length).code, 'overdraw');
      assert.equal(run(text, old.length, made.length + 1).code, 'totals');
      checked++;
    }
    if (ops.length < 7) for (const name of ['inc', 'sc', 'dec']) visit([...ops, name]);
  }
  visit([]);
  assert.equal(checked, 3279);
});
