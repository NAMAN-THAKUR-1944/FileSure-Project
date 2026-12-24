// Turns a raw filings file into a story: tidy years, the problems found, and what we did about each.
// Nothing in here touches the page, so story.test.js can run it in Node.

/* ---------- Money, dates and words, written the Indian way ---------- */

const UNITS = { rupee: 1, thousand: 1e3, lakh: 1e5, million: 1e6, crore: 1e7 };
const unitOf = name => String(name ?? 'rupees').trim().toLowerCase().replace(/s$/, '');

const whole = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const joined = new Intl.ListFormat('en-IN');
const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

export const rupees = n => `${n < 0 ? '-' : ''}₹${whole.format(Math.abs(n))}`;
const amount = n => (Number.isFinite(n) ? rupees(n) : 'an unreadable amount');

// Short form, for the chart's scale and for round milestones. Every actual figure is shown in full rupees.
export function short(n) {
  const size = Math.abs(n);
  const [unit, name] = size >= 1e7 ? [1e7, ' crore'] : size >= 1e5 ? [1e5, ' lakh'] : [1, ''];
  return `${n < 0 ? '-' : ''}₹${decimal.format(size / unit)}${name}`;
}

export const day = iso =>
  new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
export const yearName = start => `${start}-${String((start + 1) % 100).padStart(2, '0')}`;

export const count = (n, one, many = `${one}s`) => `${COUNT[n] ?? whole.format(n)} ${n === 1 ? one : many}`;
export const capital = text => text[0].toUpperCase() + text.slice(1);
export const list = items => joined.format(items.length > 6 ? [...items.slice(0, 5), `${items.length - 5} more`] : items);

/* ---------- Reading what is in the file ---------- */

const plausible = year => year >= 1850 && year <= 2100;

function readDate(text) {
  const yearFirst = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text);
  const dayFirst = /^(\d\d?)[/.-](\d\d?)[/.-](\d{4})$/.exec(text);
  const [y, m, d] = yearFirst ? yearFirst.slice(1) : dayFirst ? dayFirst.slice(1).reverse() : [];
  if (!y || !plausible(+y)) return null;
  const date = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  const real = new Date(`${date}T00:00:00Z`);
  return !isNaN(real) && real.toISOString().startsWith(date) ? date : null; // rejects 31 February
}

// A financial year is stored as the year it starts in: 2018-19 is 2018.
function readYear(text) {
  const m = /^(\d{4})-(\d\d|\d{4})$/.exec(text);
  return m && plausible(+m[1]) && (+m[1] + 1) % 100 === +m[2] % 100 ? +m[1] : null;
}

// Indian financial years run from 1 April to 31 March.
const yearOf = date => +date.slice(0, 4) - (date.slice(5) < '04-01' ? 1 : 0);

export function parseFile(text) {
  if (!text.trim()) return { filings: [] }; // an empty file is empty, not broken
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('It is not valid JSON. It may be cut off, or be a different kind of file.');
  }
  if (!Array.isArray(raw?.filings)) throw new Error('It opened, but there is no list called “filings” in it.');
  return raw;
}

// One filing in the file's own words and units, before we change anything.
export function asFiled({ form, raw }) {
  const n = v => (Number.isFinite(v) ? decimal.format(v) : String(v ?? 'blank'));
  const inr = v => (Number.isFinite(v) ? '₹' : 'amount ') + n(v);
  switch (form) {
    case 'Incorporation': return `Directors ${list([raw.directors ?? 'blank'].flat().map(String))}, capital ${inr(raw.capital_inr)}`;
    case 'Accounts': return `Revenue ${n(raw.revenue)} ${raw.unit ?? ''}, profit ${n(raw.profit)} ${raw.unit ?? ''}`;
    case 'Annual return': return `${n(raw.shareholders)} shareholders`;
    case 'Share allotment': return `${n(raw.shares)} shares for ${inr(raw.raised_inr)}`;
    case 'Loan registered':
    case 'Loan repaid': return `${raw.lender ?? 'Lender blank'}, ${inr(raw.amount_inr)}`;
    case 'Director left':
    case 'Director joined': return String(raw.name ?? 'Name blank');
    default: return Object.entries(raw).filter(([key]) => !['id', 'form', 'filed', 'financial_year'].includes(key))
      .map(([key, value]) => `${key}: ${typeof value === 'object' ? JSON.stringify(value) : value}`).join(', ');
  }
}

/* ---------- Telling the story ---------- */

const RANK = ['Unreadable', 'Our reading', 'Flaw', 'Missing', 'Revised', 'Late', 'Fixed']; // most important first

export function buildStory(raw) {
  const company = String(raw.company ?? '').trim() || 'This company';
  const problems = [];
  const checks = []; // looks odd, but is fine
  const report = (tag, title, file, page, why, year) => problems.push({ tag, title, file, page, why, year });

  // Read each row. A row we can't place in time is reported, never guessed.
  const rows = raw.filings.map((f, i) => {
    const usable = f !== null && typeof f === 'object' && typeof f.form === 'string';
    const date = usable ? readDate(f.filed) : null;
    const noYear = usable && (f.financial_year ?? null) === null;
    const year = date && (noYear ? yearOf(date) : readYear(f.financial_year));
    return { raw: f ?? {}, id: String(f?.id ?? `Row ${i + 1}`), form: usable ? f.form : 'Unknown form', date, noYear, year };
  });
  const unreadable = rows.filter(f => !f.year);
  let filings = rows.filter(f => f.year);
  if (unreadable.length) {
    report('Unreadable', `${capital(count(unreadable.length, 'filing'))} could not be read`,
      list(unreadable.map(f => f.id)), 'Left out of the story, but listed in the table of filings',
      'A filing needs a form name and a real date, such as 2019-10-29. A financial year should look like 2018-19.');
  }

  // The same filing sent twice counts once.
  const seen = new Map();
  for (const f of filings) {
    const contents = JSON.stringify(Object.entries({ ...f.raw, filed: f.date }).sort());
    f.copyOf = seen.get(contents);
    if (!f.copyOf) seen.set(contents, f);
  }
  const copies = filings.filter(f => f.copyOf);
  filings = filings.filter(f => !f.copyOf);
  if (copies.length) {
    const sameDate = copies.every(f => f.raw.filed === f.copyOf.raw.filed);
    report('Fixed', copies.length === 1 ? `Filing ${copies[0].id} appears twice` : `${capital(count(copies.length, 'filing'))} appear more than once`,
      `${copies.length === 1 ? 'Two copies' : 'Copies'} of ${list(copies.map(f => f.id))} with the same figures`, 'One copy, counted once',
      sameDate ? 'The copies match in every detail.' : 'Same number, same year, same figures. Only the way the date is written differs.', copies[0].year);
  }

  const dayFirst = rows.filter(f => f.date && f.date !== f.raw.filed);
  if (dayFirst.length) {
    report('Fixed', dayFirst.length === 1 ? 'One date is written differently' : `${capital(count(dayFirst.length, 'date'))} are written differently`,
      list(dayFirst.map(f => `${f.raw.filed} (${f.id})`)), list(dayFirst.map(f => day(f.date))),
      'The other dates put the year first. We read this as day, month, year, the usual order in India.', dayFirst[0].year);
  }

  const misplaced = [];
  let newest = '';
  for (const f of filings) {
    if (f.date < newest) misplaced.push(f);
    else newest = f.date;
  }
  filings.sort((a, b) => a.date.localeCompare(b.date));
  if (misplaced.length) {
    report('Fixed', `${capital(count(misplaced.length, 'filing'))} ${misplaced.length === 1 ? 'is' : 'are'} out of date order`,
      `${list(misplaced.map(f => f.id))} listed after later filings`, 'Every filing in the order it was made',
      'A story only makes sense if its events come in the order they happened.');
  }

  // Lay out every year from first to last, so a gap shows up as a gap.
  const lastFiled = filings.at(-1)?.date ?? '';
  const wasDue = (y, monthDay) => `${y.start + 1}-${monthDay}` <= lastFiled;
  const years = [];
  const starts = filings.map(f => f.year);
  for (let start = Math.min(...starts); start <= Math.max(...starts); start++) {
    years.push({ start, name: yearName(start), filings: filings.filter(f => f.year === start), notes: [] });
  }

  // Convert every amount to rupees. If a year was filed twice, use the revised accounts and keep the first.
  const accounts = filings.filter(f => f.form === 'Accounts');
  for (const f of accounts) {
    const unit = UNITS[unitOf(f.raw.unit)];
    const { revenue, profit } = f.raw;
    if (unit && Number.isFinite(revenue) && revenue >= 0 && Number.isFinite(profit)) {
      f.money = { revenue: Math.round(revenue * unit), profit: Math.round(profit * unit) };
    }
  }
  for (const y of years) {
    const usable = y.filings.filter(f => f.money);
    y.source = usable.findLast(f => /revis/i.test(f.raw.note)) ?? usable.at(-1);
    y.original = usable.find(f => f !== y.source);
    y.times = usable.length;
    y.money = y.source && { ...y.source.money };
    y.filed = (y.original ?? y.source)?.money;
    y.garbled = !y.source && y.filings.some(f => f.form === 'Accounts');
    y.missing = !y.source && !y.garbled && wasDue(y, '10-30');
    y.annualReturn = y.filings.find(f => f.form === 'Annual return');
    y.noReturn = !y.annualReturn && wasDue(y, '11-29');
  }
  const onFile = years.filter(y => y.money);
  onFile.forEach((y, i) => { y.before = onFile[i - 1]; });

  const units = [...new Set(accounts.filter(f => f.money).map(f => unitOf(f.raw.unit)))];
  if (units.length > 1) {
    report('Fixed', `Amounts come in ${COUNT[units.length]} different units`, capital(list(units.map(u => `${u}s`))), 'Every figure in full rupees',
      'The official accounts form, AOC-4, asks for full rupees, so we converted every amount to match it.');
  }

  const garbled = years.filter(y => y.garbled);
  if (garbled.length) {
    report('Unreadable', `Accounts with figures we can’t read: ${list(garbled.map(y => y.name))}`,
      list(garbled.map(y => asFiled(y.filings.find(f => f.form === 'Accounts')))), 'No revenue or profit for those years',
      'Accounts need a revenue, a profit and a unit: rupees, thousands, lakhs, millions or crores.', garbled[0].start);
  }

  for (const y of onFile.filter(y => y.original)) {
    const first = y.original.money, now = y.money;
    const moved = key => now[key] === first[key] ? `${key} did not change`
      : `${key} went ${now[key] > first[key] ? 'up' : 'down'} by ${rupees(Math.abs(now[key] - first[key]))}`;
    report('Revised', `The ${y.name} accounts were filed ${y.times === 2 ? 'twice' : `${COUNT[y.times] ?? y.times} times`}`,
      `First: revenue ${rupees(first.revenue)}, profit ${rupees(first.profit)} (${y.original.id}). Then: revenue ${rupees(now.revenue)}, profit ${rupees(now.profit)} (${y.source.id})`,
      'The revised figures, with the original figures beside them',
      `The later filing replaces the first. ${capital(moved('revenue'))} and ${moved('profit')}.`, y.start);
    y.notes.push({ tag: 'Revised', text: `First filed on ${day(y.original.date)} with revenue of ${rupees(first.revenue)} and profit of ${rupees(first.profit)}. The revised accounts came on ${day(y.source.date)}.` });
  }

  // Wrong unit: a year more than 20 times away from both neighbours, that fits once its unit is swapped.
  // (A wrong neighbour can only pull the average 10 times off, so 20 does not blame the wrong year.)
  // ponytail: needs accounts on both sides, so a slip in the first or last year goes unnoticed.
  onFile.forEach((y, i) => {
    const before = onFile[i - 1]?.money, after = onFile[i + 1]?.money;
    const usual = before && after && Math.sqrt(before.revenue * after.revenue);
    const off = y.money.revenue / usual;
    if (!usual || (off > 1 / 20 && off < 20)) return;
    const { revenue, profit, unit } = y.source.raw;
    const likely = Object.keys(UNITS).find(u => revenue * UNITS[u] > usual / 3 && revenue * UNITS[u] < usual * 3);
    if (!likely) return;
    const times = UNITS[likely] / UNITS[unitOf(unit)];
    y.reread = true;
    y.money = { revenue: Math.round(revenue * UNITS[likely]), profit: Math.round(profit * UNITS[likely]) };
    report('Our reading', `${y.name} looks ${whole.format(Math.max(times, 1 / times))} times too ${times > 1 ? 'small' : 'big'}`,
      asFiled(y.source), `Revenue ${rupees(y.money.revenue)}, profit ${rupees(y.money.profit)}, marked as our reading`,
      `As filed, revenue would go from ${rupees(before.revenue)} to ${rupees(y.source.money.revenue)} and then to ${rupees(after.revenue)}. Read in ${likely}s, it fits between the two. This is a judgement, so check it against the original document.`, y.start);
    y.notes.push({ tag: 'Our reading', text: `Filed as ${asFiled(y.source).toLowerCase()}. We read both in ${likely}s, because that fits the years on either side.` });
  });

  const gaps = years.filter(y => y.missing);
  if (gaps.length) {
    report('Missing', `No accounts for ${list(gaps.map(y => y.name))}`,
      `Nothing filed for ${gaps.length === 1 ? 'that year' : 'those years'}`, 'An empty space in the chart and the timeline',
      'An estimate would look like a fact, so we left it blank.', gaps[0].start);
  }

  const holders = y => y.annualReturn.raw.shareholders;
  const returns = years.filter(y => Number.isFinite(y.annualReturn?.raw.shareholders));
  const noReturn = years.filter(y => y.noReturn);
  if (noReturn.length) {
    const jump = returns.findIndex((y, i) => i && holders(y) !== holders(returns[i - 1]) && y.start - returns[i - 1].start > 1);
    const last = years.at(-1);
    report('Missing', noReturn.length === 1 ? 'One annual return is missing' : `${capital(count(noReturn.length, 'annual return'))} are missing`,
      `Nothing for ${list(noReturn.map(y => y.name))}`, 'Each of those years says its return is not on file',
      (jump > 0 ? `The return lists the shareholders, so we can’t say when the company went from ${holders(returns[jump - 1])} to ${holders(returns[jump])}.` : 'The return is where a company lists its shareholders.')
        + (last.annualReturn || last.noReturn ? '' : ` The ${last.name} return was not due until 29 November ${last.start + 1}, after the last filing here, so we did not count it.`), noReturn[0].start);
  }

  // Match each repayment to its loan, and check that it came afterwards.
  const repayments = filings.filter(f => f.form === 'Loan repaid');
  const loans = filings.filter(f => f.form === 'Loan registered').map(start => {
    const end = repayments.find(r => !r.loan && r.raw.lender === start.raw.lender && r.raw.amount_inr === start.raw.amount_inr);
    if (end) end.loan = start;
    return { start, end, flawed: end?.date < start.date };
  });
  for (const { start, end } of loans.filter(l => l.flawed)) {
    end.flawed = true;
    report('Flaw', 'A loan was repaid before it was registered',
      `Repaid ${day(end.date)} (${end.id}). Registered ${day(start.date)} (${start.id})`, 'Both dates as filed, marked as a flaw',
      `A loan is registered first and repaid later, so one of these dates is wrong. ${numberHint(end, start, filings)}We have not changed either date.`, end.year);
    years.find(y => y.start === end.year).notes.push({ tag: 'Flaw', text: `The filings say the ${start.raw.lender} loan was repaid on ${day(end.date)}, before it was registered on ${day(start.date)}. One of the two dates is wrong. We show both as filed.` });
  }
  const orphans = repayments.filter(r => !r.loan);
  if (orphans.length) {
    report('Flaw', `${capital(count(orphans.length, 'loan repayment'))} with no matching loan`, list(orphans.map(f => `${asFiled(f)} (${f.id})`)),
      'Shown as filed, marked as a flaw', 'No loan from the same lender for the same amount was ever registered.', orphans[0].year);
  }

  for (const y of onFile) {
    const sent = (y.original ?? y.source).date;
    const newCompany = y === years[0] && sent <= `${y.start + 2}-01-30`; // a first annual meeting may be held later
    if (sent <= `${y.start + 1}-10-30` || newCompany) continue;
    if (y.start === 2019 && sent <= '2021-01-30') {
      checks.push({ title: `The ${y.name} accounts came in later than usual`, text: `They were filed on ${day(sent)}, and the usual last date is 30 October. But because of Covid, companies could hold that year’s annual meeting as late as 31 December 2020, which allowed accounts up to 30 January 2021.` });
    } else {
      report('Late', `The ${y.name} accounts were filed late`, `Filed on ${day(sent)}`, 'The figures as filed', `The usual last date was 30 October ${y.start + 1}.`, y.start);
    }
  }

  const events = filings.filter(f => f.noYear);
  if (events.length) {
    checks.push({ title: `${capital(count(events.length, 'filing'))} ${events.length === 1 ? 'has' : 'have'} no financial year`, text: 'They record one-off events, such as a loan or a new director, and not a year of accounts, so the blank is normal. We placed each one in the April to March year it was filed in.' });
  }
  problems.sort((a, b) => RANK.indexOf(a.tag) - RANK.indexOf(b.tag));

  // Give each year a title and a few plain sentences.
  let topRevenue = 0, topProfit = 0, lastReturn;
  for (const y of years) {
    y.title = titleOf(y, topRevenue, topProfit);
    y.text = y.filings.map(tellEvent).filter(Boolean);
    if (y.money && y.filings[0].form === 'Incorporation') y.text.push('These accounts cover only the part of the year after that.');
    if (y.missing) y.text.unshift('There are no accounts for this year, so we have left its revenue and profit blank.');
    if (returns.includes(y)) {
      if (lastReturn && holders(y) !== holders(lastReturn)) y.text.push(`It now had ${count(holders(y), 'shareholder')}, compared with ${COUNT[holders(lastReturn)] ?? holders(lastReturn)} in ${lastReturn.name}.`);
      lastReturn = y;
    }
    if (!y.money) continue;
    if (y.before) y.text.push(tellGrowth(y));
    const passed = milestone(topProfit, y.money.profit);
    if (passed) y.text.push(`Profit passed ${short(passed)} for the first time.`);
    topRevenue = Math.max(topRevenue, y.money.revenue);
    topProfit = Math.max(topProfit, y.money.profit);
  }

  return {
    company, note: raw.note, rows, years, onFile, problems, checks, lastFiled,
    headline: headline(onFile, gaps),
    lead: lead(company, onFile, gaps, filings.length),
    ...moneyLines(onFile),
    facts: facts(years, onFile, filings, loans, lastReturn),
  };
}

// Filing numbers run in sequence, so a filing's neighbours hint at when it was really made.
function numberHint(filing, after, filings) {
  const number = f => +(/(\d+)\D*$/.exec(f.id)?.[1] ?? NaN);
  const below = filings.filter(f => number(f) < number(filing)).sort((a, b) => number(b) - number(a))[0];
  const above = filings.filter(f => number(f) > number(filing)).sort((a, b) => number(a) - number(b))[0];
  if (!below || !above || below.date > above.date || below.date <= after.date) return '';
  return `The number ${filing.id} falls between ${below.id} (${day(below.date)}) and ${above.id} (${day(above.date)}), so the loan may really have been repaid around then. `;
}

const milestone = (before, now) => before > 0 && [1e10, 1e9, 1e8, 1e7].find(m => before < m && now >= m);

function titleOf(y, topRevenue, topProfit) {
  if (y.filings.some(f => f.form === 'Incorporation')) return 'The company begins';
  if (y.missing) return 'The missing year';
  if (!y.money) return y.garbled ? 'Figures we can’t read' : 'No accounts yet';
  const { revenue, profit } = y.money;
  const before = y.before?.money;
  if (profit < 0) return before?.profit < 0 ? 'Another loss' : 'A loss-making year';
  if (before?.profit < 0) return topProfit > 0 ? 'Back in profit' : 'Its first profit';
  const passed = milestone(topRevenue, revenue);
  if (passed) return `Past ${short(passed)}`;
  if (!before) return 'The first accounts on file';
  const change = revenue / before.revenue;
  return change >= 1.5 ? 'A big jump' : change >= 1.1 ? 'Steady growth' : change >= 0.98 ? 'Holding steady' : 'Revenue slips';
}

function tellEvent({ form, raw, date, flawed }) {
  switch (form) {
    case 'Accounts':
    case 'Annual return': return '';
    case 'Incorporation': {
      const who = Array.isArray(raw.directors) && raw.directors.length ? list(raw.directors.map(String)) : 'Its founders';
      return `${who} registered the company on ${day(date)}${Number.isFinite(raw.capital_inr) ? ` with ${rupees(raw.capital_inr)} of capital` : ''}.`;
    }
    case 'Share allotment': return raw.shares > 0 && Number.isFinite(raw.raised_inr)
      ? `It raised ${rupees(raw.raised_inr)} by issuing ${whole.format(raw.shares)} new shares, at ${rupees(raw.raised_inr / raw.shares)} each.` : 'It issued new shares.';
    case 'Loan registered': return `It registered a loan of ${amount(raw.amount_inr)} from ${raw.lender ?? 'a lender'} on ${day(date)}.`;
    case 'Loan repaid': return flawed ? '' : `Its loan of ${amount(raw.amount_inr)} from ${raw.lender ?? 'a lender'} was filed as repaid on ${day(date)}.`; // a flawed one gets a note instead
    case 'Director left': return `${raw.name ?? 'A director'} left the board.`;
    case 'Director joined': return `${raw.name ?? 'A new director'} joined the board.`;
    default: return `It filed: ${form}.`;
  }
}

function tellGrowth({ start, money, before }) {
  if (!before.money.revenue) return '';
  const times = money.revenue / before.money.revenue;
  const base = start - before.start > 1 ? `the last accounts on file, from ${before.name}` : 'the year before';
  if (times >= 2) return `Revenue was ${times.toFixed(1)} times ${base}.`;
  const percent = Math.round((times - 1) * 100);
  return percent > 0 ? `Revenue rose ${percent}% on ${base}.` : percent < 0 ? `Revenue fell ${-percent}% from ${base}.` : `Revenue was about the same as ${base}.`;
}

function headline(onFile, gaps) {
  if (!onFile.length) return ['No accounts here,', 'so no revenue', 'or profit to show.'];
  const first = onFile[0], last = onFile.at(-1);
  const times = last.money.revenue / first.money.revenue;
  const losses = onFile.filter(y => y.money.profit < 0).length;
  return [
    `${capital(count(last.start - first.start + 1, 'year'))},`,
    first === last || !Number.isFinite(times) ? `${rupees(last.money.revenue)} of revenue,`
      : times >= 2 ? `${whole.format(times)} times the revenue,` : `revenue ${times >= 1 ? 'up' : 'down'} ${Math.abs(Math.round((times - 1) * 100))}%,`,
    gaps.length ? `${count(gaps.length, 'year')} missing.` : losses ? `${count(losses, 'loss-making year')}.` : 'no years missing.',
  ];
}

function lead(company, onFile, gaps, total) {
  if (!onFile.length) return `${company} has ${count(total, 'filing')} on file, but none with a revenue and profit we can read.`;
  const first = onFile[0], last = onFile.at(-1);
  const losses = onFile.filter(y => y.money.profit < 0).map(y => y.name);
  return [
    `${company} brought in ${rupees(first.money.revenue)} in ${first.name}${first === last ? '' : ` and ${rupees(last.money.revenue)} in ${last.name}`}.`,
    losses.length ? `It made a loss in ${list(losses)}.` : 'No year on file made a loss.',
    gaps.length ? `There are no accounts for ${list(gaps.map(y => y.name))}.` : '',
    `This is the story in its ${count(total, 'filing')}.`,
  ].filter(Boolean).join(' ');
}

function moneyLines(onFile) {
  if (!onFile.length) return { moneyLine: '', filedLine: '' };
  const falls = onFile.filter(y => y.before && y.money.revenue < y.before.money.revenue);
  const best = onFile.reduce((a, b) => (b.money.profit > a.money.profit ? b : a));
  const worst = onFile.reduce((a, b) => (b.money.profit < a.money.profit ? b : a));
  const slip = onFile.find(y => y.reread);
  const next = slip && onFile[onFile.indexOf(slip) + 1];
  const growth = onFile.length === 1 ? 'Only one year of accounts is on file.'
    : !falls.length ? 'Revenue grew every year on file.'
    : falls.length <= 2 ? `Revenue grew every year on file except ${list(falls.map(y => y.name))}.`
    : `Revenue fell in ${falls.length} of the ${onFile.length} years on file.`;
  const profit = best.money.profit <= 0 ? '' : ` The best profit was ${rupees(best.money.profit)} in ${best.name}${worst.money.profit < 0 ? `, and the worst loss was ${rupees(-worst.money.profit)} in ${worst.name}` : ''}.`;
  return {
    moneyLine: growth + profit,
    filedLine: `These are the figures as first filed, with nothing corrected.${slip ? ` Revenue seems to collapse to ${rupees(slip.filed.revenue)} in ${slip.name}, then grow ${whole.format(next.filed.revenue / slip.filed.revenue)} times in a single year.` : ''}`,
  };
}

// Where the company stands at its last filing.
function facts(years, onFile, filings, loans, lastReturn) {
  const result = [];
  const last = onFile.at(-1);
  if (last) {
    const kept = Math.round((last.money.profit / last.money.revenue) * 100);
    result.push({ label: `Revenue in ${last.name}`, value: rupees(last.money.revenue),
      text: last.money.profit < 0 ? `It made a loss of ${rupees(-last.money.profit)}.` : kept > 0 ? `It kept about ₹${kept} of every ₹100 as profit.` : 'It roughly broke even.' });
  }

  let board = [], gone;
  for (const { form, raw, date } of filings) {
    if (form === 'Incorporation') board.push(...[raw.directors ?? []].flat().map(String));
    if (form === 'Director joined' && raw.name) board.push(String(raw.name));
    if (form === 'Director left') { board = board.filter(name => name !== raw.name); gone = { name: raw.name ?? 'A director', date }; }
  }
  if (board.length) {
    result.push({ label: board.length === 1 ? 'Director' : 'Directors', value: list(board), text: gone ? `${gone.name} left. That was filed on ${day(gone.date)}.` : 'No director has left.' });
  }

  if (loans.length) {
    const open = loans.filter(l => !l.end).length;
    result.push({ label: loans.length === 1 ? `Loan from ${loans[0].start.raw.lender ?? 'a lender'}` : 'Loans',
      value: loans.length === 1 ? amount(loans[0].start.raw.amount_inr) : capital(count(loans.length, 'loan')),
      text: loans.some(l => l.flawed) ? 'Filed as repaid, but with a flawed date. Ask for proof that it is closed.' : open ? `${capital(count(open, 'loan'))} with no repayment on file.` : 'Filed as repaid.' });
  }

  const missing = years.filter(y => y.missing).length;
  const due = years.filter(y => y.money || y.garbled).length + missing;
  const returned = years.filter(y => y.annualReturn).length;
  result.push({ label: 'Paperwork on file', value: `Accounts for ${due - missing} of ${due} years`,
    text: `Annual returns for ${returned} of ${returned + years.filter(y => y.noReturn).length}.${lastReturn ? ` The latest, for ${lastReturn.name}, lists ${count(lastReturn.annualReturn.raw.shareholders, 'shareholder')}.` : ''}` });
  return result;
}
