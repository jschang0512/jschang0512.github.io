// Share images for the Research Toolkit tools (assets/og/toolkit-<tool>.png), drawn from .github/scripts/og-toolkit.html.
// Only the images whose text, drawing or page style changed are drawn again: assets/og/toolkit-og.json keeps a
// fingerprint of each. A tool page that still points at the general toolkit image is switched to its own.
// A tool folder with no entry in og-toolkit.html is listed as a warning (its text has to be written by hand).
// Run: node .github/scripts/og-toolkit.mjs   (needs Playwright with Chromium, and a CJK font such as Noto Sans CJK)
import { readFileSync, writeFileSync, existsSync, readdirSync, appendFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const tpl = join(root, '.github/scripts/og-toolkit.html');
const og = join(root, 'assets/og');
const manifestFile = join(og, 'toolkit-og.json');
const manifest = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')) : {};
const say = (s) => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + '\n'); };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
const url = (t) => pathToFileURL(tpl).href + '#' + t;
await page.goto(url('forestplot'));
const { sigs, style } = await page.evaluate(() => ({ sigs: window.OG_SIG, style: document.querySelector('style').textContent }));
if (!sigs) throw new Error('og-toolkit.html does not set window.OG_SIG');

const drawn = [];
for (const [tool, sig] of Object.entries(sigs)) {
  const hash = createHash('sha1').update(sig + '\n' + style).digest('hex').slice(0, 12);
  const png = join(og, `toolkit-${tool}.png`);
  if (manifest[tool] === hash && existsSync(png)) continue;
  await page.goto('about:blank');
  await page.goto(url(tool));
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: png, clip: { x: 0, y: 0, width: 1200, height: 630 } });
  manifest[tool] = hash;
  drawn.push(tool);
}
await browser.close();
writeFileSync(manifestFile, JSON.stringify(manifest, null, 1) + '\n');
say(drawn.length ? `Share images drawn: ${drawn.join(', ')}` : 'Share images: all up to date.');

// every tool page points at its own image; tool folders without an entry are reported
const toolDir = join(root, 'Research-toolkit');
const tools = readdirSync(toolDir, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(toolDir, d.name, 'index.html'))).map((d) => d.name);
const missing = [];
for (const t of tools) {
  if (!sigs[t]) { missing.push(t); continue; }
  const f = join(toolDir, t, 'index.html'), c = readFileSync(f, 'utf8');
  const fixed = c.replace('assets/og/research-toolkit.png', `assets/og/toolkit-${t}.png`);
  if (fixed !== c) { writeFileSync(f, fixed); say(`${t}/index.html now uses its own share image.`); }
}
if (missing.length) say(`⚠ No share image text for: ${missing.join(', ')}. Add them to INFO and ART in .github/scripts/og-toolkit.html.`);
