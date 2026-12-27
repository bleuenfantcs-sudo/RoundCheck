import { mkdirSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { audit, vocabulary } from './audit.mjs';
import { verifyBundle } from './host.mjs';

// Never resolve paths from an imported case. The archive has three fixed names.
export function saveCase(dir, item, result, rule, advice) {
  mkdirSync(dir);
  copyFileSync(rule.file, join(dir, 'rules.json'));
  copyFileSync(advice.file, join(dir, 'advice.json'));
  const report = {
    schema: 'roundcheck-case-v1',
    item,
    result,
    citations: [JSON.parse(rule.cite), JSON.parse(advice.cite)],
  };
  writeFileSync(join(dir, 'case.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
}

// A receipt says which query ran. Recompute every number from the shared input.
// No report field can select a module, server, command or pack.
export async function replay(dir, read) {
  const report = JSON.parse(readFileSync(join(dir, 'case.json'), 'utf8'));
  assert.equal(report.schema, 'roundcheck-case-v1');
  const rule = await read('operations');
  const checkedRules = verifyBundle(join(dir, 'rules.json'), 'operations', rule.objectId);
  const actual = audit(report.item, vocabulary(rule.card));
  assert.deepEqual(report.result, actual, 'Case disagrees with a fresh computation');
  const advice = await read(actual.code);
  const checkedAdvice = verifyBundle(join(dir, 'advice.json'), actual.code, advice.objectId);
  assert.deepEqual(
    report.citations,
    [JSON.parse(checkedRules.cite), JSON.parse(checkedAdvice.cite)],
    'Citation differs from saved receipt',
  );
  return actual;
}
