import { readFileSync, copyFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { mount, retrieve, topics, verifyBundle, evidence, pin, image, cli } from './host.mjs';
import { vocabulary, audit } from './audit.mjs';
import { saveCase, replay } from './case.mjs';

const args = process.argv.slice(2);
const restore = args[0] === '--replay' && args.length === 2 ? args.splice(0, 2)[1] : null;
const save = args[0] === '--save' && args.length >= 5 ? args.splice(0, 2)[1] : null;
const capture = args[0] === '--capture';
const check = args[0] === '--check';
if (
  capture || check
    ? args.length !== 1
    : !(args.length === 0 || args.length === 3 || (args.length === 4 && args[3] === '--even'))
) {
  throw Error('Usage: npm run audit -- 12 18 "4pb 7aum" [--even]');
}
const cases = {
  shortfall: { base: 12, target: 18, pattern: '4pb 7aum' },
  overdraw: { base: 12, target: 12, pattern: '11sc dec' },
  totals: { base: 12, target: 17, pattern: '(sc inc)x6' },
  spacing: { base: 12, target: 15, pattern: '(aum 2pb)x3 3pb', even: true },
  balanced: { base: 12, target: 15, pattern: '(inc 3sc)x3', even: true },
};
await mount(async (session) => {
  const { results } = await session.call('knolo_verify');
  assert.equal(results.length, 1);
  const [v] = results;
  assert.ok(v.valid && v.byteSha256 === pin.sha256 && v.stateRoot === pin.stateRoot);
  async function read(topic) {
    const data = await retrieve(session, topic);
    const path = join(evidence, topic + '.json');
    if (check || capture) {
      const source = readFileSync(
        new URL('./skills/' + topic + '/SKILL.md', import.meta.url),
        'utf8',
      ).trim();
      assert.equal(data.card, source, 'Retrieved card differs from source');
    }
    if (capture) {
      copyFileSync(data.file, path);
      for (const part of ['verify', 'cite'])
        writeFileSync(join(evidence, topic + '.' + part + '.json'), data[part]);
    }
    if (check) {
      const saved = verifyBundle(path, topic, data.objectId);
      for (const part of ['verify', 'cite'])
        assert.deepEqual(
          JSON.parse(saved[part]),
          JSON.parse(readFileSync(join(evidence, topic + '.' + part + '.json'))),
        );
    }
    return data;
  }
  if (restore !== null) {
    console.log('Recomputed case and verified both citations:', await replay(restore, read));
    return;
  }
  const rule = await read('operations');
  const table = vocabulary(rule.card);
  if (!capture && !check) {
    const item = args.length
      ? {
          base: Number(args[0]),
          target: Number(args[1]),
          pattern: args[2],
          even: args[3] === '--even',
        }
      : cases.shortfall;
    const outcome = audit(item, table);
    const advice = await read(outcome.code);
    console.log(JSON.stringify(outcome, null, 2) + '\n\n' + advice.card);
    if (save !== null) saveCase(save, item, outcome, rule, advice);
    console.log('\nQuery evidence only. Counts are computed locally.');
    console.log(
      save !== null ? 'Case saved with both receipts.' : 'Temporary bundles expire on exit.',
    );
    console.log(
      JSON.stringify(
        { vocabulary: JSON.parse(rule.cite), guidance: JSON.parse(advice.cite) },
        null,
        2,
      ),
    );
    return;
  }
  const ids = { operations: rule.objectId };
  const cards = { operations: rule };
  for (const [name, c] of Object.entries(cases)) {
    const result = audit(c, table);
    assert.equal(result.code, name);
    const card = await read(result.code);
    ids[name] = card.objectId;
    cards[name] = card;
    console.log(c.pattern, JSON.stringify(result));
  }
  assert.equal(new Set(Object.values(ids)).size, Object.keys(topics).length);
  if (check) {
    const dir = join(session.home, 'example-case');
    const outcome = audit(cases.shortfall, table);
    saveCase(dir, cases.shortfall, outcome, rule, cards.shortfall);
    const fromSession = async (name) => cards[name];
    assert.deepEqual(await replay(dir, fromSession), outcome);
    const reportPath = join(dir, 'case.json');
    const original = readFileSync(reportPath, 'utf8');
    const edited = JSON.parse(original);
    edited.result.firstUnused = 11;
    writeFileSync(reportPath, JSON.stringify(edited));
    await assert.rejects(replay(dir, fromSession), /fresh computation/);
    writeFileSync(reportPath, original);
    copyFileSync(cards.balanced.file, join(dir, 'advice.json'));
    await assert.rejects(replay(dir, fromSession), /Different question/);
    console.log(
      'PASS: replayed a saved case and caught a false computed field and a swapped receipt.',
    );
    assert.throws(
      () => verifyBundle(join(evidence, 'balanced.json'), 'shortfall', ids.shortfall),
      /Different question/,
    );
    const changed = JSON.parse(readFileSync(join(evidence, 'shortfall.json')));
    changed.receipt.query = '"Balanced counts"';
    const altered = join(session.home, 'altered.json');
    writeFileSync(altered, JSON.stringify(changed));
    for (const verb of ['verify', 'cite']) {
      assert.throws(
        () => cli('receipt', verb, altered, '--pack', image),
        (err) => err.status > 0 && (verb !== 'cite' || !err.stdout.trim()),
      );
    }
    console.log(
      'PASS: six live cards and archived receipts. Wrong valid card and altered query refused.',
    );
  }
});
