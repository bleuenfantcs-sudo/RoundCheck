import {
  mkdtempSync,
  mkdirSync,
  cpSync,
  readFileSync,
  writeFileSync,
  rmSync,
  copyFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const dest = join(root, 'evidence');
const home = mkdtempSync(join(tmpdir(), 'roundcheck-build-'));
const config = join(home, 'box.config.json');
function box(cmd, ...args) {
  return execFileSync(
    process.execPath,
    [join(root, 'node_modules/@knolo/box/bin/knolo-box.mjs'), cmd, '--config', config, ...args],
    {
      cwd: home,
      env: {
        HOME: home,
        USERPROFILE: home,
        PATH: process.env.PATH,
        SystemRoot: process.env.SystemRoot,
      },
      encoding: 'utf8',
    },
  );
}
try {
  cpSync(join(root, 'skills'), join(home, 'skills'), { recursive: true });
  mkdirSync(join(home, 'managed'));
  mkdirSync(join(home, 'export'));
  box(
    'init',
    '--skills',
    join(home, 'skills'),
    '--managed-skills',
    join(home, 'managed'),
    '--agent',
    'publisher',
  );
  box('build');
  box('export', '--out', join(home, 'export'), '--license', 'Apache-2.0');
  const built = join(home, '.knolo', 'box');
  const pin = JSON.parse(readFileSync(join(built, 'pins.json'), 'utf8'));
  const { sha256, stateRoot } = pin.skills ?? pin.scopes?.skills ?? {};
  if (!sha256 || !stateRoot) throw Error('Missing skills pin: ' + JSON.stringify(pin));
  mkdirSync(dest, { recursive: true });
  copyFileSync(join(home, 'export', 'skills.v5'), join(dest, 'skills.v5'));
  copyFileSync(join(built, 'policy.json'), join(dest, 'policy.json'));
  writeFileSync(join(dest, 'pin.json'), JSON.stringify({ sha256, stateRoot }, null, 2) + '\n');
  console.log({ sha256, stateRoot });
} finally {
  rmSync(home, { recursive: true, force: true });
}
