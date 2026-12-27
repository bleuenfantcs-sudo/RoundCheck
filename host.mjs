import { spawn, execFileSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('.', import.meta.url));
export const evidence = join(root, 'evidence');
export const image = join(evidence, 'skills.v5');
export const pin = JSON.parse(readFileSync(join(evidence, 'pin.json'), 'utf8'));
const bin = (name) =>
  join(root, 'node_modules', '@knolo', name === 'knolo' ? 'cli' : 'mcp', 'bin', name + '.mjs');
const env = (home) => ({
  HOME: home,
  USERPROFILE: home,
  PATH: process.env.PATH,
  SystemRoot: process.env.SystemRoot,
});
export function cli(...args) {
  return execFileSync(process.execPath, [bin('knolo'), ...args], {
    encoding: 'utf8',
    timeout: 15000,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: env(tmpdir()),
  });
}

// Single-flight, read-only JSON-RPC client. No listening port and no external server.
export async function mount(run) {
  const home = mkdtempSync(join(tmpdir(), 'roundcheck-reader-'));
  const config = join(home, 'knolo-mcp.json');
  const auditDir = join(home, 'audit');
  mkdirSync(auditDir);
  writeFileSync(
    config,
    JSON.stringify({
      agentId: 'roundcheck',
      sessionId: 'demo',
      auditDir,
      mounts: [
        {
          id: 'stitches',
          path: image,
          ...pin,
          policyPath: join(evidence, 'policy.json'),
          agents: ['roundcheck'],
          principal: 'box:reader',
        },
      ],
    }),
  );
  const proc = spawn(process.execPath, [bin('knolo-mcp'), '--config', config], {
    cwd: home,
    env: env(home),
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  const reader = createInterface({ input: proc.stdout });
  const messages = reader[Symbol.asyncIterator]();
  let seq = 0;
  const exited = new Promise((resolve) => proc.once('close', resolve));
  const send = (msg) => proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n');
  async function rpc(method, params) {
    const id = ++seq;
    const timeout = setTimeout(() => proc.kill(), 15000);
    try {
      send({ id, method, params });
      while (true) {
        const { done, value } = await messages.next();
        if (done) throw Error('MCP session ended while waiting for ' + method);
        const response = JSON.parse(value);
        if (response.id !== id) continue;
        if (response.error) throw Error(response.error.message);
        return response.result;
      }
    } finally {
      clearTimeout(timeout);
    }
  }
  async function call(name, args = {}) {
    const r = await rpc('tools/call', { name, arguments: args });
    if (r.isError) throw Error(r.content[0].text);
    return r.structuredContent;
  }
  try {
    await rpc('initialize', {
      protocolVersion: '2025-11-25',
      capabilities: {},
      clientInfo: { name: 'roundcheck', version: '1.0.0' },
    });
    send({ method: 'notifications/initialized' });
    return await run({ call, config, home });
  } finally {
    proc.stdin.end();
    const kill = setTimeout(() => proc.kill(), 1500);
    await exited;
    clearTimeout(kill);
    reader.close();
    rmSync(home, { recursive: true, force: true });
  }
}

export const topics = {
  operations: 'Loop accounting',
  shortfall: 'Unworked stitches',
  overdraw: 'Marker crossing',
  totals: 'Output mismatch',
  spacing: 'Circular spacing',
  balanced: 'Balanced counts',
};

export function verifyBundle(path, topic, expectedObject) {
  const verify = cli('receipt', 'verify', path, '--pack', image);
  const checked = JSON.parse(verify);
  assert.equal(checked.ok, true);
  assert.equal(checked.decision, 'allow');
  assert.equal(checked.integrity, 'record-and-replay');
  assert.equal(checked.byteSha256, pin.sha256);
  assert.equal(checked.stateRoot, pin.stateRoot);
  // A valid bundle for the same image might still answer a different question.
  const { receipt } = JSON.parse(readFileSync(path, 'utf8'));
  assert.equal(receipt.query, JSON.stringify(topics[topic]), 'Different question');
  assert.equal(receipt.match, 'all');
  assert.equal(receipt.hitCount, 1);
  assert.equal(receipt.queryResult.hits[0].objectId, expectedObject, 'Different card');
  const cite = cli('receipt', 'cite', path, '--pack', image);
  assert.equal(JSON.parse(cite).pack.stateRoot, pin.stateRoot);
  return { verify, cite };
}

export async function retrieve({ call, home, config }, topic) {
  const query = JSON.stringify(topics[topic]);
  const { hits } = await call('knolo_search', { query });
  assert.equal(hits.length, 1, 'Expected one card for ' + topic);
  const { imageId, objectId, stateRoot, match, receiptId } = hits[0];
  assert.equal(stateRoot, pin.stateRoot);
  assert.equal(match, 'all');
  const record = await call('knolo_get', { imageId, objectId, stateRoot });
  assert.equal(record.objectId, objectId);
  const file = join(home, receiptId + '.json');
  cli('receipt', 'export', receiptId, '--config', config, '--out', file);
  const outputs = verifyBundle(file, topic, objectId);
  const header = 'source: skills/' + topic + '/SKILL.md\n';
  assert.ok(record.content.startsWith(header), 'Unexpected card source');
  const card = record.content.slice(record.content.indexOf('\n\n') + 2).trim();
  return { topic, objectId, file, card, ...outputs };
}
