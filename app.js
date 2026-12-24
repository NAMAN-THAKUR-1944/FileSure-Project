// Draws the story on the page and answers clicks. The facts come from story.js, the motion from effects.js.
import { asFiled, buildStory, capital, count, day, list, parseFile, rupees, short, yearName } from './story.js';
import { flip, reveal } from './effects.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const main = $('main');

// Every value goes through here, so text inside a filings file can never run as code on the page.
class Safe { constructor(text) { this.text = text; } }
const clean = v => Array.isArray(v) ? v.map(clean).join('')
  : v instanceof Safe ? v.text
  : v === false || v == null ? ''
  : String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const html = (parts, ...values) => new Safe(parts.reduce((out, part, i) => out + clean(values[i - 1]) + part));

const FIRST_YEARS = 12, FIRST_ROWS = 40; // a very long file starts short, with a button for the rest
const NEEDS_A_LOOK = ['Unreadable', 'Our reading', 'Flaw', 'Missing', 'Late'];

const tag = name => html`<span class="tag ${NEEDS_A_LOOK.includes(name) && 'look'}">${name}</span>`;
const gain = n => (n < 0 ? 'Loss' : 'Profit');
const size = n => rupees(Math.abs(n));
// Running text, with each year held together so "2016-17" never splits at the hyphen.
const prose = text => new Safe(clean(text).replace(/\b\d{4}-\d\d\b(?!-)/g, '<span class="whole">$&</span>'));

/* ---------- The parts of the page, top to bottom ---------- */

function carton(state, label, sheets = '') {
  return html`
  <div class="carton ${state}" data-tilt><div class="turn"><div class="box">
    <i class="side back"></i><i class="side left"></i><i class="side base"></i>
    ${sheets}
    <i class="side right"></i>
    <div class="side front"><p>${label}</p></div>
    <i class="flap at-back"></i><i class="flap at-left"></i><i class="flap at-right"></i><i class="flap at-front"></i>
    ${state === 'taped' && html`<i class="strip"></i>`}
  </div></div></div>`;
}

function hero(s) {
  const n = Math.min(5, s.years.length);
  const picked = Array.from({ length: n }, (_, i) => s.years[Math.round(i * (s.years.length - 1) / Math.max(1, n - 1))]);
  const sheets = picked.map((y, i) => html`
    <a class="sheet ${!y.money && 'blank'}" href="#y${y.start}" style="--i:${i};--n:${n}">
      <b>${y.name}</b> <span>${y.money ? rupees(y.money.revenue) : 'No accounts'}</span></a>`);
  return html`
  <section class="hero"><i class="wash"></i><i class="wash two"></i>
    <div class="wrap">
      <div class="words">
        <h1 tabindex="-1">${s.headline.map(line => html`<span class="line"><span>${line}</span></span> `)}</h1>
        <p class="lead" data-in>${prose(s.lead)}</p>
        <p class="actions" data-in>
          <a class="btn" href="#years">Read the story</a>
          ${s.problems.length > 0 && html`<a class="btn quiet" href="#problems">See the ${count(s.problems.length, 'problem')}</a>`}
        </p>
        ${s.note && html`<p class="fine" data-in>${s.note}</p>`}
      </div>
      ${carton('open', html`<b>${s.company}</b><small>${count(s.years.flatMap(y => y.filings).length, 'filing')}, ${s.years[0].name} to ${s.years.at(-1).name}</small>`, sheets)}
    </div>
  </section>`;
}

function money(s) {
  if (!s.onFile.length) return '';
  const changed = s.onFile.some(y => y.filed.revenue !== y.money.revenue || y.filed.profit !== y.money.profit);
  return html`
  <section class="money dark" id="money"><i class="glow"></i><i class="glow two"></i>
    <div class="wrap">
      <h2 data-in>How revenue and profit changed</h2>
      <p class="lead" id="money-line" role="status" data-in>${prose(s.moneyLine)}</p>
      <div class="lie-flat"><div class="panel glass" data-in>
        <div class="panel-top">
          <div class="readout"></div>
          ${changed && html`<fieldset class="switch"><legend>Figures to show</legend>
            <label><input type="radio" name="version" value="money" checked><span>Corrected</span></label>
            <label><input type="radio" name="version" value="filed"><span>As filed</span></label>
          </fieldset>`}
        </div>
        <div class="chart ${s.years.length > FIRST_YEARS && 'many'}"><div class="lines" aria-hidden="true"></div><div class="scroller"><div class="plot" style="--n:${s.years.length}" role="group" aria-label="Revenue and profit for each year">
          ${s.years.map((y, i) => html`<button class="col" type="button" style="--i:${Math.min(i, 14)}">
            ${y.money ? html`<i class="bar rev"></i><i class="bar pro"></i>` : html`<span class="void">No accounts</span>`}
            <span class="yr">${y.name}</span></button>`)}
        </div></div></div>
        ${s.onFile.some(y => y.reread) && html`<p class="key"><i></i> Striped bars are our reading of the file. The reason is in the problems below.</p>`}
      </div></div>
    </div>
  </section>`;
}

function yearCard(y, i) {
  const figure = key => html`<div><dt>${key === 'profit' ? gain(y.money.profit) : 'Revenue'}</dt><dd>${size(y.money[key])}
    ${y.filed[key] !== y.money[key] && html`<small>${y.original ? 'First filed as' : 'Filed as'} <del>${rupees(y.filed[key])}</del></small>`}</dd></div>`;
  const papers = Math.min(4, y.filings.length);
  return html`
  <li class="year" id="y${y.start}" data-in ${i >= FIRST_YEARS && 'hidden'}><div class="leaf">
    ${Array.from({ length: papers }, (_, n) => html`<i class="paper" style="--i:${n + 1}"></i>`)}
    <article class="card ${!y.money && 'blank'}" data-tilt>
      <h3><span>${y.name}</span> ${y.title}</h3>
      ${y.money && html`<dl class="figures">${figure('revenue')}${figure('profit')}</dl>`}
      ${y.text.length > 0 && html`<p>${prose(y.text.join(' '))}</p>`}
      ${y.notes.map(n => html`<p class="note">${tag(n.tag)} ${prose(n.text)}</p>`)}
      <p class="fine">${y.filings.length ? `From ${y.filings.length === 1 ? 'filing' : 'filings'} ${list(y.filings.map(f => f.id))}.` : 'Nothing was filed for this year.'}
        ${y.noReturn && 'The annual return is not on file.'}</p>
    </article>
  </div></li>`;
}

const years = s => html`
  <section class="years" id="years">
    <div class="spine dark">
      <h2 data-in>What happened, year by year</h2>
      <div class="stick">
        <p class="big" aria-hidden="true"><span></span></p>
        <p class="now" aria-hidden="true"></p>
        <i class="gauge"></i>
        <nav class="rail ${s.years.length > FIRST_YEARS && 'many'}" aria-label="Go to a year">
          ${s.years.map(y => html`<a href="#y${y.start}" class="${!y.money && 'blank'}" aria-label="${y.name}"><span>${y.name.slice(2)}</span></a>`)}
        </nav>
      </div>
    </div>
    <div class="cards">
      <ol>${s.years.map(yearCard)}</ol>
      ${s.years.length > FIRST_YEARS && html`<button class="btn more" type="button">Show the other ${count(s.years.length - FIRST_YEARS, 'year')}</button>`}
    </div>
  </section>`;

const now = s => html`
  <section class="now-band dark" id="now"><i class="glow"></i><i class="glow two"></i>
    <div class="wrap">
      <h2 data-in>Where the company stands now</h2>
      <p class="lead" data-in>As of its last filing, on ${day(s.lastFiled)}.</p>
      <dl class="facts">${s.facts.map(f => html`<div class="glass" data-in data-tilt><dt>${f.label}</dt><dd>${f.value}</dd><dd class="more-text">${prose(f.text)}</dd></div>`)}</dl>
    </div>
  </section>`;

const slip = p => html`
  <li data-in><article class="slip" data-tilt>
    <h4>${tag(p.tag)} ${p.title}</h4>
    <dl class="change"><div><dt>In the file</dt><dd>${prose(p.file)}</dd></div><div><dt>On this page</dt><dd>${prose(p.page)}</dd></div></dl>
    <p>${prose(p.why)} ${p.year && html`<a href="#y${p.year}">Go to ${yearName(p.year)}</a>`}</p>
  </article></li>`;

function problems(s) {
  const look = s.problems.filter(p => NEEDS_A_LOOK.includes(p.tag));
  const done = s.problems.filter(p => !look.includes(p));
  const group = (items, kind, title, text) => items.length > 0 && html`
    <div class="group"><div data-in><h3>${title}</h3><p>${text}</p></div><ul class="${kind}">${items.map(slip)}</ul></div>`;
  return html`
  <section class="problems" id="problems"><i class="wash"></i>
    <div class="wrap">
      <h2 data-in>${s.problems.length ? `${capital(count(s.problems.length, 'problem'))} in the filings, and what we did` : 'We found no problems in these filings'}</h2>
      <p class="lead" data-in>${s.problems.length ? 'For each one: what the file says, what this page shows, and why.' : 'Every filing could be read, and nothing is missing or repeated.'}</p>
      ${group(look, 'slips', `${capital(count(look.length, 'problem'))} to check yourself`, 'The filings alone can’t settle these. Compare them with the original documents.')}
      ${group(done, 'slips rows', `${capital(count(done.length, 'problem'))} already sorted out`, 'The filings hold the answer, so we fixed these on the page.')}
      ${s.checks.length > 0 && html`<div class="group"><div data-in><h3>Odd, but not wrong</h3><p>These look like mistakes at first. They are not.</p></div>
        <ul class="odd">${s.checks.map(c => html`<li data-in><h4>${c.title}</h4><p>${prose(c.text)}</p></li>`)}</ul></div>`}
    </div>
  </section>`;
}

const table = s => html`
  <section class="raw" id="filings"><div class="wrap"><details>
    <summary>See ${s.rows.length === 1 ? 'the only filing' : `all ${s.rows.length} filings`} as they were sent</summary>
    <div class="sheet-scroll" tabindex="0" role="region" aria-label="All filings as sent"><table>
      <thead><tr><th>Number</th><th>Form</th><th>Filed on</th><th>Financial year</th><th>What it says</th></tr></thead>
      <tbody>${s.rows.map((f, i) => html`<tr ${i >= FIRST_ROWS && 'hidden'}><td>${f.id}</td><td>${f.form}${f.copyOf && ' (copy)'}</td>
        <td>${f.raw.filed ?? 'Blank'}</td><td>${f.raw.financial_year ?? 'Blank'}</td><td>${asFiled(f)}</td></tr>`)}</tbody>
    </table></div>
    ${s.rows.length > FIRST_ROWS && html`<button class="btn quiet more" type="button">Show the other ${count(s.rows.length - FIRST_ROWS, 'filing')}</button>`}
  </details></div></section>`;

const opener = () => html`
  <section class="open dark" id="open"><i class="glow"></i><div class="wrap">
    <h2 data-in>Open another company’s filings</h2>
    <p class="lead" data-in>Any file laid out like this one will work. It stays on your device and is never uploaded.</p>
    <label class="drop glass" data-in><input type="file" accept=".json,application/json"><span class="btn">Choose a file</span> <span>or drop it here</span></label>
    ${original && html`<p class="samples" data-in>See how the page copes with
      <button type="button" data-sample="empty">an empty file</button>
      <button type="button" data-sample="broken">a broken file</button>
      <button type="button" data-sample="long">a very long file</button>
      <button type="button" data-sample="original">Tarangini’s file</button></p>`}
    <a class="btn quiet to-top" href="#story" data-in>Back to Top</a>
  </div></section>`;

const stuck = (state, label, title, help) => html`
  <section class="hero"><i class="wash"></i><i class="wash two"></i>
    <div class="wrap">
      <div class="words">
        <h1 tabindex="-1"><span class="line"><span>${title}</span></span></h1>
        <p class="lead" data-in>${help}</p>
        <p class="actions" data-in>${original
          ? html`<a class="btn" href="#open">Choose another file</a> <button class="btn quiet" type="button" data-sample="original">Go back to Tarangini</button>`
          : html`<a class="btn" href="">Reload the page</a>`}</p>
      </div>
      ${carton(state, html`<b>${label}</b>`)}
    </div>
  </section>`;

/* ---------- Making it respond ---------- */

// Round steps such as ₹5 crore, about three to an axis.
function steps(low, high) {
  const rough = Math.max(high, -low) / 3;
  if (!rough) return [0];
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].find(n => n * power >= rough) * power;
  const all = [];
  for (let at = Math.ceil(low / step) * step; at <= high; at += step) all.push(at);
  return all;
}

function wireChart(s) {
  const plot = $('.plot');
  if (!plot) return;
  const cols = $$('.col', plot);
  let version = 'money'; // or 'filed'

  function pick(i) {
    const y = s.years[i], m = y[version];
    cols.forEach((c, n) => c.setAttribute('aria-pressed', n === i));
    $('.readout').innerHTML = clean(html`<strong>${y.name}</strong>${m
      ? html`<dl><div><dt>Revenue</dt><dd>${rupees(m.revenue)}</dd></div><div class="${m.profit < 0 && 'loss'}"><dt>${gain(m.profit)}</dt><dd>${size(m.profit)}</dd></div></dl>`
      : html`<p>There are no accounts on file for this year.</p>`}`);
  }

  function draw() {
    const shown = s.onFile.map(y => y[version]);
    const top = Math.max(1, ...shown.map(m => m.revenue)) * 1.04;
    const high = Math.max(0, ...shown.map(m => m.profit)) * 1.04, low = Math.min(0, ...shown.map(m => m.profit)) * 1.04;
    const range = high - low || 1;
    s.years.forEach((y, i) => {
      const m = y[version], col = cols[i];
      col.setAttribute('aria-label', m ? `${y.name}: revenue ${rupees(m.revenue)}, ${gain(m.profit).toLowerCase()} ${size(m.profit)}` : `${y.name}: no accounts on file`);
      if (!m) return;
      col.style.setProperty('--revenue', m.revenue / top);
      col.style.setProperty('--profit', Math.abs(m.profit) / range);
      col.style.setProperty('--from', (high - Math.max(m.profit, 0)) / range);
      col.classList.toggle('loss', m.profit < 0);
      col.classList.toggle('striped', Boolean(y.reread) && version === 'money');
    });
    const line = (kind, at, value) => html`<p class="${kind}" style="--at:${at}"><span>${short(value).replace(' crore', ' Cr').replace(' lakh', ' L')}</span></p>`;
    $('.lines').innerHTML = clean(html`<b class="rev">Revenue</b><b class="pro">Profit and loss</b>
      ${steps(0, top).map(v => line('rev', 1 - v / top, v))}${steps(low, high).map(v => line('pro', (high - v) / range, v))}`);
    pick(cols.findIndex(c => c.ariaPressed === 'true'));
  }

  pick(s.years.indexOf(s.onFile.at(-1)));
  draw();
  plot.parentElement.scrollLeft = plot.scrollWidth;
  for (const type of ['pointerover', 'focusin', 'click']) {
    plot.addEventListener(type, event => { const col = event.target.closest('.col'); if (col) pick(cols.indexOf(col)); });
  }
  plot.addEventListener('keydown', event => {
    const next = cols[cols.indexOf(document.activeElement) + ({ ArrowLeft: -1, ArrowRight: 1 }[event.key] ?? NaN)];
    if (next) { event.preventDefault(); next.focus(); }
  });
  $('.switch')?.addEventListener('change', event => {
    version = event.target.value;
    $('#money-line').innerHTML = clean(prose(version === 'money' ? s.moneyLine : s.filedLine));
    draw();
  });
}

// The big year on the side follows whichever card is in the middle of the screen.
function wireYears(s) {
  const cards = $$('.year'), links = $$('.rail a');
  const top = Math.max(1, ...s.onFile.map(y => y.money.revenue));
  const show = i => {
    const y = s.years[i];
    flip($('.big span'), y.name);
    $('.stick .now').textContent = y.money ? `Revenue ${rupees(y.money.revenue)}` : 'No accounts on file';
    $('.gauge').style.setProperty('--revenue', y.money ? y.money.revenue / top : 0);
    $('.gauge').classList.toggle('blank', !y.money);
    links.forEach((a, n) => { a.classList.toggle('past', n <= i); a.ariaCurrent = n === i ? 'true' : null; });
  };
  const middle = new IntersectionObserver(() => {
    if (!cards[0].isConnected) return middle.disconnect(); // another file has been opened since
    show(Math.max(0, cards.findLastIndex(c => !c.hidden && c.getBoundingClientRect().top < innerHeight / 2)));
  }, { rootMargin: '0px 0px -50% 0px' });
  cards.forEach(card => middle.observe(card));
  show(0);
}

/* ---------- Opening a file, whatever is in it ---------- */

function render(title, parts, story) {
  main.innerHTML = clean(parts);
  document.title = title;
  $('.top nav').hidden = !story;
  if (story) { wireChart(story); wireYears(story); }
  reveal(main);
}

const refuse = (state, label, title, help) => render(title, [stuck(state, label, title, help), opener()]);

function open(text) {
  let story;
  try {
    const raw = parseFile(text);
    if (!raw.filings.length) return refuse('empty', 'No filings', 'There are no filings in this file.', 'Choose a file with at least one filing in it, or go back to Tarangini’s story.');
    story = buildStory(raw);
  } catch (error) {
    // parseFile says what is wrong in plain words. Anything else is a surprise, so log it for whoever has to fix it.
    const known = error.constructor === Error;
    if (!known) console.error(error);
    return refuse('taped', 'Can’t be read', 'This file can’t be opened.', `${known ? error.message : 'Something in it is not in the format we expect.'} Check the file, then open it again.`);
  }
  if (!story.years.length) return refuse('taped', 'Can’t be read', 'None of these filings can be read.', 'Each one needs a form name and a real date, such as 2019-10-29. Check the file, then open it again.');
  render(`${story.company}: its story, told from its filings`,
    [hero(story), money(story), years(story), now(story), problems(story), table(story), opener()], story);
}

// The reader opened something new: go back to the top, and tell screen readers what is there.
function restart() {
  main.classList.add('again');
  scrollTo({ top: 0, behavior: 'instant' });
  $('h1').focus({ preventScroll: true });
}

async function openFile(file) {
  if (!file) return;
  // ponytail: 5 MB is about 30,000 filings. Drawing more than that at once would freeze a phone.
  if (file.size > 5e6) refuse('taped', 'Too big', 'This file is too big to open.', 'This page opens files of up to 5 MB.');
  else open(await file.text().catch(() => 'not a file')); // someone dropped a folder
  restart();
}

// 47 years of filings under a very long name, to test the page with.
function longFile() {
  const filings = [{ id: 'L1000', form: 'Incorporation', filed: '1978-05-02', financial_year: null, directors: ['Kamala Subramaniam', 'Venkataraghavan Krishnamoorthy'], capital_inr: 50000 }];
  for (let y = 1978, revenue = 9; y < 2025; y++, revenue *= 1.13 + 0.1 * Math.sin(y)) {
    const financial_year = yearName(y);
    filings.push({ id: `A${y}`, form: 'Accounts', filed: `${y + 1}-10-28`, financial_year, unit: 'lakhs', revenue: +revenue.toFixed(2), profit: +(revenue * 0.1 * Math.cos(y * 1.7)).toFixed(2) });
    filings.push({ id: `R${y}`, form: 'Annual return', filed: `${y + 1}-11-27`, financial_year, shareholders: 2 + Math.floor((y - 1978) / 6) });
  }
  return JSON.stringify({ note: 'Made up to test this page with a very long file.', company: 'Shri Venkateshwara Corrugated Boxes, Cartons and Industrial Packaging Materials Manufacturing Company of Coimbatore Private Limited', filings });
}

let original = '';
const samples = { original: () => original, empty: () => '', broken: () => original.slice(0, 900), long: longFile };

main.addEventListener('click', event => {
  const { target } = event;
  const sample = target.closest('[data-sample]');
  if (sample) { open(samples[sample.dataset.sample]()); restart(); }
  const more = target.closest('.more');
  if (more) {
    $$('[hidden]', more.parentElement).forEach(el => { el.hidden = false; });
    more.remove();
  }
  const link = target.closest('a[href^="#y"]');
  if (link && $(link.hash)?.hidden) $('.cards .more').click(); // the year is still behind the button
});
main.addEventListener('change', event => { if (event.target.type === 'file') openFile(event.target.files[0]); });
for (const type of ['dragover', 'dragleave', 'drop']) {
  main.addEventListener(type, event => {
    const drop = event.target.closest('.drop');
    if (!drop) return;
    event.preventDefault();
    drop.classList.toggle('over', type === 'dragover');
    if (type === 'drop') openFile(event.dataTransfer.files[0]);
  });
}

const reply = await fetch('filings.json').catch(() => null);
if (reply?.ok) {
  original = await reply.text();
  open(original);
} else {
  refuse('taped', 'Not here yet', 'The filings did not load.', 'Check your connection, then reload the page.');
}
