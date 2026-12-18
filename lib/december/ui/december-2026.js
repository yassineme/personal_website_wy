'use strict';

const get = id => document.getElementById(id);
const format = options => new Intl.DateTimeFormat('en-GB', {timeZone:'Europe/Berlin', ...options});
const full = format({dateStyle:'full'});
const short = format({weekday:'short'});
const heading = format({weekday:'long', day:'numeric', month:'short'});
const date = day => new Date(Date.UTC(2026, 11, day, 12));
const days = Array.from({length:15}, (_, i) => i + 17);
const plans = new Map();
const todos = new Map();
const buttons = new Map();
const specialDays = {
  24: ['By 14:00', 'Christmas Eve', 'Most shops in Hamburg close by 14:00. Today counts as a working day.'],
  25: ['Holiday', 'Christmas Day', 'Public holiday across Germany. Most shops are closed.'],
  26: ['Holiday', 'Second Christmas Day', 'Saturday and a public holiday across Germany. Most shops are closed.'],
  31: ['Varies', 'New Year’s Eve', 'Today counts as a working day. Some shops close early.']
};
const tips = {
  17: 'You have five full weekdays for errands before Christmas Eve, including today.',
  18: 'Last Friday before Christmas. Handle weekday appointments before the weekend.',
  19: 'Last Saturday before Christmas. Most shops close tomorrow.',
  20: 'Shops reopen tomorrow for three full shopping days before Christmas Eve.',
  21: 'Three full shopping days remain before the Christmas closures.',
  22: 'Tomorrow is the last full shopping day before Christmas.',
  23: 'Finish your shopping today. Most shops close by 14:00 tomorrow and reopen on 28 December.',
  24: 'Shop this morning. Most stores reopen on Monday, 28 December.',
  25: 'The holiday continues tomorrow, followed by Sunday closures.',
  26: 'Tomorrow is Sunday. Plan your next shopping trip for Monday, 28 December.',
  27: 'Shops reopen tomorrow after the Christmas break.',
  28: 'First regular shopping day after Christmas. Three full weekdays remain before New Year’s Eve.',
  29: 'Today and tomorrow are the last two full shopping days of the year.',
  30: 'Finish errands today if you need regular opening hours.',
  31: 'Check opening hours before leaving. Tomorrow is a public holiday.'
};
const publicHolidays = new Set([25, 26]);
function dayInfo(day) {
  const weekday = date(day).getUTCDay();
  const weekend = weekday === 0 || weekday === 6;
  const [label, title, note] = specialDays[day] ?? (weekday === 0
    ? ['Closed', 'Sunday', 'Most shops in Hamburg are closed.']
    : weekend ? ['Weekend', 'Saturday', 'Regular Saturday shopping hours in Hamburg.']
    : ['Working', 'Working day', 'Regular weekday shopping hours in Hamburg.']);
  return {label, title, note, special: weekend || !!specialDays[day], working: !weekend && !publicHolidays.has(day)};
}

let previewDay;
function preview(day) {
  previewDay = day;
  const info = dayInfo(day);
  get('preview').classList.toggle('special', info.special);
  get('preview-date').textContent = heading.format(date(day));
  get('occasion').textContent = info.title;
  get('details').textContent = info.note;
  get('tip').textContent = tips[day];
  const tasks = plans.get(day).concat(todos.get(day)).filter(item => item.text.trim());
  get('preview-progress').textContent = tasks.length
    ? tasks.filter(item => item.done).length + ' of ' + tasks.length + ' complete'
    : 'No tasks set';
}

function remainingWorkdays(current) {
  return days.filter(day => day > current && dayInfo(day).working).length;
}
let today, selected;

let csrf, version, timer;
let dirty = false, saving = false, blocked = false;
function status(message) {
  get('storage').textContent = message;
}
function scheduleSave() {
  dirty = true;
  if (blocked) return;
  status('Saving to Google Sheets…');
  clearTimeout(timer);
  timer = setTimeout(flush, 650);
}
async function flush() {
  if (!dirty || saving || blocked) return;
  dirty = false;
  saving = true;
  try {
    const response = await fetch('/api/december', {
      method:'POST', credentials:'same-origin',
      headers:{'X-December-Planner':'1','Content-Type':'application/json','X-CSRF-Token':csrf},
      body:JSON.stringify({version, items:days.flatMap(day => plans.get(day)), todos:days.flatMap(day => todos.get(day))})
    });
    const data = await response.json();
    if (!response.ok || !data.version) throw Error(data.error);
    version = data.version;
    if (!dirty) status('Saved to Google Sheets');
  } catch {
    blocked = dirty = true;
    status('Save unconfirmed. Copy your edits, then reload to check Google Sheets.');
  } finally {
    saving = false;
    if (dirty && !blocked) scheduleSave();
  }
}
window.addEventListener('beforeunload', event => {
  if (dirty || saving) {
    event.preventDefault();
    event.returnValue = true;
  }
});

function updateOverall() {
  const priorities = days.flatMap(day => plans.get(day)).filter(item => item.text.trim());
  const total = priorities.length;
  const done = priorities.filter(item => item.done).length;
  const bar = get('overall-bar');
  bar.max = total || 1;
  bar.value = done;
  const percent = total ? Math.round(100 * done / total) : 0;
  const summary = total ? `${done} of ${total} complete · ${percent}%` : 'No priorities set';
  if (get('overall-count').textContent !== summary) {
    get('overall-count').textContent = summary;
    bar.setAttribute('aria-valuetext', summary);
  }
}

function updateDay(day) {
  const button = buttons.get(day);
  const priorities = plans.get(day).filter(item => item.text.trim());
  const errands = todos.get(day).filter(item => item.text.trim());
  const items = priorities.concat(errands);
  const done = items.filter(item => item.done).length;
  const status = done + ' of ' + items.length + ' complete';
  button.lastChild.textContent = items.length ? (done === items.length ? '✓' : '●') : '';
  button.setAttribute('aria-label', [full.format(date(day)), dayInfo(day).title, dayInfo(day).note, tips[day], items.length && status].filter(Boolean).join(', '));
  button.setAttribute('aria-pressed', day === selected);
  button.classList.toggle('past', day < today);
  if (day === today) button.setAttribute('aria-current','date');
  else button.removeAttribute('aria-current');
  if (day === selected) {
    const summary = list => list.length ? list.filter(item => item.done).length + ' of ' + list.length + ' done' : '';
    get('progress').textContent = summary(priorities);
    get('todo-count').textContent = summary(errands);
    get('add-todo').hidden = errands.length === 10;
  }
}

function select(day) {
  selected = day;
  get('selected').textContent = heading.format(date(day));
  preview(day);
  get('jump').textContent = 'Plan ' + day + ' Dec ↓';
  renderList(day, false);
  renderList(day, true);
  days.forEach(updateDay);
}

function renderList(day, isTodo) {
  const list = isTodo ? todos.get(day) : plans.get(day);
  const target = get(isTodo ? 'todos' : 'tasks');
  target.replaceChildren();
  list.forEach((item, index) => {
    if (isTodo && !item.text.trim() && (index !== 0 || list.some(entry => entry.text.trim()))) return;
    appendField(day, isTodo, index);
  });
}

function appendField(day, isTodo, index) {
    const target = get(isTodo ? 'todos' : 'tasks');
    const item = (isTodo ? todos : plans).get(day)[index];
    const kind = isTodo ? 'To-do' : 'Priority';
    const row = document.createElement('div');
    row.className = 'task';
    const label = document.createElement('label');
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = item.done;
    check.name = 'completed-' + kind + index;
    check.setAttribute('aria-label','Complete ' + kind + ' ' + (index + 1));
    label.append(check);
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 500;
    input.name = kind + '-' + index;
    input.autocomplete = 'off';
    input.setAttribute('aria-label',kind + ' ' + (index + 1));
    input.placeholder = isTodo ? 'Enter a to-do…' : 'Enter priority ' + (index + 1) + '…';
    input.value = item.text;
    check.disabled = !item.text.trim();
    function save() {
      item.text = input.value;
      check.disabled = !item.text.trim();
      if (check.disabled) check.checked = false;
      item.done = check.checked;
      updateDay(day);
      updateOverall();
      if (previewDay === day) preview(day);
      scheduleSave();
    }
    input.addEventListener('input', save);
    check.addEventListener('change', save);
    row.append(label,input);
    target.append(row);
    input.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault();
      if (isTodo && item.text.trim() && !get('add-todo').hidden) addTodo();
      else if (!isTodo) (row.nextElementSibling || get('todos')).querySelector('input[type=text]').focus();
    });
    return input;
}

function addTodo() {
  const index = todos.get(selected).findIndex(item => !item.text.trim());
  if (index < 0) return;
  const existing = document.getElementsByName('To-do-' + index)[0];
  (existing || appendField(selected, true, index)).focus();
}
get('add-todo').addEventListener('click', addTodo);

function refresh() {
  const now = new Date();
  const parts = format({year:'numeric',month:'numeric',day:'numeric'}).formatToParts(now);
  const part = type => Number(parts.find(p => p.type === type).value);
  const current = 31 + (Date.UTC(part('year'),part('month')-1,part('day')) - Date.UTC(2026,11,31)) / 86400000;
  if (today === current) return;
  const follow = selected === today && !get('plan').contains(document.activeElement);
  today = current;
  const left = Math.max(0,31-today);
  const working = remainingWorkdays(today);
  get('work-count').textContent = working + (working === 1 ? ' working day left' : ' working days left');
  get('work-total').textContent = days.includes(today) && dayInfo(today).working
    ? ' · ' + (working + 1) + ' including today' : '';
  const past = Math.min(365,Math.max(0,334+today-1));
  get('now').textContent = full.format(now);
  get('count').textContent = left;
  get('unit').textContent = left === 1 ? 'day left' : 'days left';
  get('caption').textContent = today > 31 ? 'December 2026 has ended.' : today === 31 ?
    'Today is the last day of 2026.' : 'Until 31 December · ' + (left+1) + ' days including today';
  get('elapsed').textContent = past + ' of 365 days passed';
  get('year').replaceChildren(...Array.from({length:365}, (_,i) => {
    const dot = document.createElement('i');
    if (i < past) dot.className = 'past';
    return dot;
  }));
  if (follow || !selected) select(Math.min(31,Math.max(17,today)));
  else days.forEach(updateDay);
}

function mount(items, entries) {
  for (const day of days) {
    const offset = (day - 17) * 3;
    const start = (day - 17) * 10;
    todos.set(day, entries.slice(start, start + 10));
    plans.set(day, items.slice(offset, offset + 3));
    const button = document.createElement('button');
    const weekday = document.createElement('span');
    weekday.className = 'mono';
    weekday.textContent = short.format(date(day));
    const info = dayInfo(day);
    button.classList.toggle('special', info.special);
    const tag = document.createElement('span');
    tag.className = 'day-tag';
    tag.textContent = info.label;
    button.append(weekday,String(day),tag,document.createElement('small'));
    button.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'touch') preview(day);
    });
    button.addEventListener('focus', () => preview(day));
    button.addEventListener('blur', () => preview(selected));
    button.addEventListener('click', () => select(day));
    buttons.set(day,button);
    get('dates').append(button);
  }
  get('dates').addEventListener('pointerleave', () => {
    const focused = days.find(day => buttons.get(day).matches(':focus-visible'));
    preview(focused ?? selected);
  });
  updateOverall();
  refresh();
  setInterval(refresh, 30000);
  window.addEventListener('pageshow',refresh);
  document.addEventListener('visibilitychange',refresh);
}

function calendarOnly(message) {
  get('loading').textContent = message;
  document.querySelector('.overall').hidden = true;
  document.querySelector('.plan-link').hidden = true;
  document.querySelector('.skip').href = '#dates';
  const empty = count => Array.from({length:count}, () => ({text:'', done:false}));
  mount(empty(45), empty(150));
}

async function start() {
  const invite = new URLSearchParams(location.hash.slice(1)).get('setup');
  if (invite) history.replaceState(null, '', location.pathname);
  try {
    if (invite) {
      const setup = await fetch('/api/december', {
        method:'POST', credentials:'same-origin',
        headers:{'X-December-Planner':'1','Content-Type':'application/json'},
        body:JSON.stringify({invite})
      });
      if (!setup.ok) return calendarOnly('Setup link unavailable or expired. Open a fresh private link.');
    }
    const response = await fetch('/api/december', {cache:'no-store', credentials:'same-origin', headers:{'X-December-Planner':'1'}});
    if (response.status === 401) return calendarOnly('Open your private setup link on this device to see your lists.');
    if (response.status === 503) return calendarOnly('Google Sheets is unavailable. Check the planner setup and reload.');
    const data = await response.json();
    if (!response.ok || !data.csrf || !data.version || data.items?.length !== 45 || data.todos?.length !== 150) throw Error();
    csrf = data.csrf;
    version = data.version;
    mount(data.items, data.todos);
    get('loading').hidden = true;
    get('plan').hidden = false;
    status('Connected to Google Sheets');
  } catch {
    calendarOnly('Couldn’t load your lists. Check your connection and reload the page.');
  }
}
window.addEventListener('pageshow', event => {
  if (event.persisted && !dirty && !saving) location.reload();
});
start();
