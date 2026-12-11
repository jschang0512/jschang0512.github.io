// Runs the Research Toolkit smoke test, the drug lookup tests, the PhD tracker's feed tests and the Splitbill ledger tests on this
// computer with one command:
//   node .github/scripts/test-local.mjs
// Playwright (the same version as CI) is installed once into a folder outside the repository (~/.cache/rt-tests),
// the two test scripts are run from there against this checkout, and a local server on port 8765 is started if none
// is running. The browser is Playwright's own Chromium by default (downloaded once, and kept apart from Edge and
// Chrome updates); CHANNEL=msedge or CHANNEL=chrome uses an installed browser instead. ONLY=smoke, ONLY=drugs, ONLY=trip, ONLY=phd or ONLY=splitbill runs one of them.
import { existsSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execSync, spawn, spawnSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url)), repo = join(here, '../..');
const cache = join(homedir(), '.cache', 'rt-tests'), PW = '1.49.1', PORT = 8765, BASE = `http://localhost:${PORT}`;
const channel = process.env.CHANNEL || 'chromium', only = process.env.ONLY || '';

mkdirSync(cache, { recursive: true });
if (!existsSync(join(cache, 'node_modules', 'playwright'))) {
  console.log(`Installing Playwright ${PW} into ${cache} (once)…`);
  execSync(`npm install --no-save --no-package-lock --prefix "${cache}" playwright@${PW}`, { stdio: 'inherit' });
}
if (channel === 'chromium') execSync('npx playwright install chromium', { cwd: cache, stdio: 'inherit' });
for (const f of ['toolkit-smoke.mjs', 'drugs-test.mjs', 'trip-test.mjs']) copyFileSync(join(here, f), join(cache, f));

const up = () => fetch(`${BASE}/Research-toolkit/`).then((r) => r.ok, () => false);
let server = null;
if (!(await up())) {
  console.log(`Starting a server for ${repo} on port ${PORT}…`);
  server = spawn('npx', ['-y', 'http-server', `"${repo}"`, '-p', String(PORT), '-c-1', '--silent'], { shell: true, stdio: 'ignore' });
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
  if (!(await up())) { console.error('The server did not start.'); stop(); process.exit(1); }
}
function stop() {
  if (!server) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
  else server.kill();
}

const env = { ...process.env, BASE, ROOT: join(repo, 'Research-toolkit'), FIX: join(repo, '.github', 'fixtures', 'tw-drugs'), ...(channel === 'chromium' ? { CHANNEL: '' } : { CHANNEL: channel }) };
const runs = [['smoke', 'toolkit-smoke.mjs', 'Toolkit smoke test'], ['drugs', 'drugs-test.mjs', 'Drug lookup tests'], ['trip', 'trip-test.mjs', 'Trip page tests'], ['phd', 'phd-test.mjs', 'PhD feed tests', here], ['splitbill', 'ledger-test.mjs', 'Splitbill ledger tests', join(repo, 'splitbill', 'tests')]].filter(([k]) => !only || k === only);
let failed = [];
for (const [, file, name, dir = cache] of runs) {
  console.log(`\n=== ${name} ===`);
  const r = spawnSync(process.execPath, [join(dir, file)], { cwd: dir, env, stdio: 'inherit' });
  if (r.status !== 0) failed.push(name);
}
stop();
console.log(failed.length ? `\nFailed: ${failed.join(', ')}` : '\nAll passed.');
process.exit(failed.length ? 1 : 0);
