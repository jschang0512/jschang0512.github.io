// Tests for .github/scripts/phd-feeds.mjs against the fake Google Alerts feeds in .github/fixtures/phd/.
//   node .github/scripts/phd-test.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { parseFeed, build, deadlineOf, realUrl, isPhd } from './phd-feeds.mjs';

const fix = process.env.PHD_FIX || join(dirname(fileURLToPath(import.meta.url)), '../fixtures/phd');
const feed = (f) => parseFeed(readFileSync(join(fix, f), 'utf8'));
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('✓ ' + name); };

const pe = feed('alert-pe.xml'), ebm = feed('alert-ebm.xml');
t('reads every entry, with the alert name and plain-text titles', () => {
  assert.equal(pe.length, 5); assert.equal(ebm.length, 4);
  assert.equal(pe[0].alert, 'PhD pharmacoepidemiology');
  assert.equal(ebm[0].alert, 'PhD "evidence synthesis"');
  assert.ok(!/[<>]|&lt;|&amp;/.test(pe[0].title + ebm[3].title), 'no tags or entities left');
  assert.match(ebm[3].title, /reviews & GRADE/);
});
t('takes the real link out of the Google redirect and drops tracking parameters', () => {
  assert.equal(pe[0].url, 'https://phd.example.org/projects/antidepressant-safety');
  assert.equal(realUrl('https://example.org/a?utm_source=x&id=3#top'), 'https://example.org/a?id=3');
});
t('keeps PhD adverts, leaves out postdocs and news', () => {
  assert.deepEqual(pe.map(isPhd), [true, false, false, true, true]);
  assert.deepEqual(ebm.map(isPhd), [true, true, false, true]);
});
t('reads deadlines written in several ways', () => {
  assert.equal(deadlineOf('Deadline: 15 January 2027.'), '2027-01-15');
  assert.equal(deadlineOf('Applications close on March 31, 2027.'), '2027-03-31');
  assert.equal(deadlineOf('Closing date: 28/02/2027.'), '2027-02-28');
  assert.equal(deadlineOf('Apply by 2027-02-01.'), '2027-02-01');
  assert.equal(deadlineOf('截止日期 2027年1月5日'), '2027-01-05');
  assert.equal(deadlineOf('Starts 1 October 2027.'), null, 'a start date is not a deadline');
  assert.equal(deadlineOf('Deadline 31 February 2027'), null, 'impossible dates are ignored');
});

const day1 = build([...pe, ...ebm], null, new Date('2026-12-05T00:00:00Z'));
t('merges the same advert found by two alerts, drops expired ones, sorts topics', () => {
  assert.equal(day1.items.length, 4);
  assert.equal(day1.added, 4);
  const a = day1.items.find((it) => /antidepressant/.test(it.title));
  assert.deepEqual(a.alerts, ['PhD pharmacoepidemiology', 'PhD "evidence synthesis"']);
  assert.deepEqual(a.topics, ['db', 'ebm', 'pe']);
  assert.equal(a.deadline, '2027-01-15');
  assert.equal(a.org, 'University of Example');
  assert.ok(!day1.items.some((it) => /expired/.test(it.url)));
});
t('a later run keeps the first-seen date and counts only new adverts', () => {
  const extra = { alert: 'x', title: 'PhD studentship in drug safety using registries', url: 'https://new.example.org/1', text: 'Deadline 1 March 2027', date: '' };
  const day2 = build([...pe, extra], day1, new Date('2026-12-06T00:00:00Z'));
  assert.equal(day2.added, 1);
  assert.equal(day2.items.length, 5);
  assert.equal(day2.items.find((it) => /antidepressant/.test(it.title)).first, '2026-12-05');
  assert.equal(day2.items.find((it) => /antidepressant/.test(it.title)).last, '2026-12-06');
  assert.equal(day2.items[0].url, 'https://new.example.org/1', 'newest first');
});
t('adverts leave the list after their deadline or after 120 days', () => {
  assert.equal(build([], day1, new Date('2027-01-16T00:00:00Z')).items.some((it) => it.deadline === '2027-01-15'), false);
  assert.equal(build([], day1, new Date('2027-04-10T00:00:00Z')).items.length, 0);
});
console.log(`\nAll ${n} PhD feed tests passed.`);
