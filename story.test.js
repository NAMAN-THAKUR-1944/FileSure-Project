// Checks the facts the page is built on. Run it with: node story.test.js
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildStory, parseFile } from './story.js';

const story = buildStory(parseFile(readFileSync(new URL('filings.json', import.meta.url), 'utf8')));
const year = name => story.years.find(y => y.name === name);

// Every amount is in rupees, and the year with no accounts stays blank.
assert.deepEqual(story.years.map(y => [y.name, y.money?.revenue, y.money?.profit]), [
  ['2016-17', 1840000, -310000],
  ['2017-18', 9640000, 410000],
  ['2018-19', 21470000, 1820000],
  ['2019-20', 19830000, -2260000],
  ['2020-21', undefined, undefined],
  ['2021-22', 41290000, 2980000],
  ['2022-23', 63800000, 5400000],
  ['2023-24', 89100000, 7700000],
  ['2024-25', 112460000, 10230000],
]);

assert.equal(story.headline.join(' '), 'Nine years, 61 times the revenue, one year missing.');

// The figures as first filed are still there next to the ones we use.
assert.deepEqual(year('2021-22').filed, { revenue: 40290000, profit: 3150000 });
assert.deepEqual(year('2023-24').filed, { revenue: 891000, profit: 77000 });
assert.deepEqual(story.years.filter(y => y.reread).map(y => y.name), ['2023-24']);

// All nine problems, and the two things that only look odd.
assert.deepEqual(story.problems.map(p => `${p.tag}: ${p.title}`), [
  'Our reading: 2023-24 looks 100 times too small',
  'Flaw: A loan was repaid before it was registered',
  'Missing: No accounts for 2020-21',
  'Missing: Five annual returns are missing',
  'Revised: The 2021-22 accounts were filed twice',
  'Fixed: Filing S1081 appears twice',
  'Fixed: One date is written differently',
  'Fixed: Three filings are out of date order',
  'Fixed: Amounts come in three different units',
]);
assert.deepEqual(story.checks.map(c => c.title), [
  'The 2019-20 accounts came in later than usual',
  'Six filings have no financial year',
]);

// One-off events land in the April to March year they were filed in.
const placed = form => story.years.find(y => y.filings.some(f => f.form === form)).name;
assert.equal(placed('Share allotment'), '2018-19');
assert.equal(placed('Loan registered'), '2019-20');
assert.equal(placed('Director joined'), '2020-21');

// Empty, broken and strange files.
assert.deepEqual(parseFile(' \n').filings, []);
for (const bad of ['{"filings": [', 'hello', 'null', '[]', '{"filings": {}}']) assert.throws(() => parseFile(bad), Error);

const strange = buildStory({ filings: [
  null, 7, 'text', {}, { form: 'Accounts', filed: '2019-02-31', financial_year: '2017-18' },
  { form: 'Accounts', filed: '2019-10-30', financial_year: '2018-19', unit: 'dozens', revenue: 5, profit: 1 },
  { form: 'Accounts', filed: '2020-10-30', financial_year: '2019-20', unit: 'Lakh', revenue: 5, profit: 1 },
  { form: 'Loan repaid', filed: '2020-05-01', lender: null },
] });
assert.equal(strange.company, 'This company');
assert.equal(strange.rows.filter(r => !r.year).length, 5); // 31 February is not a date
assert.equal(strange.years[0].title, 'Figures we can’t read');
assert.equal(strange.onFile[0].money.revenue, 500000);
assert.equal(buildStory({ filings: [null] }).years.length, 0);

console.log('All checks passed.');
