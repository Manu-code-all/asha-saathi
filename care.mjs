import { dateKey } from './visits.mjs';
import { followUpDates, reminderCalendar } from './schedule.mjs';

const taskKey = 'asha-saathi-care-v1';
const kinds = { pregnancy: 'गर्भावस्था', newborn: 'नवजात', immunization: 'टीकाकरण', tb: 'टीबी', incentive: 'प्रोत्साहन' };
const money = new Intl.NumberFormat('hi-IN', { style: 'currency', currency: 'INR' });

function download(filename, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(value) {
  const text = String(value ?? '');
  const safe = /^[\s\uFEFF]*[=+\-@]/u.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function visitCsv(records) {
  const columns = ['patient_id', 'category', 'follow_up_date', 'completed', 'bp', 'weight_kg', 'pregnancy_month', 'pregnancy_weeks', 'medicine', 'recorded_at'];
  const rows = records.map(row => [row.patientId, row.category, row.date, Boolean(row.done), row.bp, row.weight, row.month, row.pregnancyWeeks, row.medicine, row.recordedAt]);
  return '\uFEFF' + [columns, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function mountCare({ patients, records, changed }) {
  const $ = id => document.getElementById(id);
  const form = $('care-form');
  const kindInput = form.elements.kind;
  const amountInput = form.elements.amount;
  const status = $('care-status');
  let tasks = [];
  try {
    const stored = JSON.parse(localStorage.getItem(taskKey) || '[]');
    if (Array.isArray(stored)) tasks = stored;
  } catch {
    status.textContent = 'सेव किए गए काम नहीं खुल सके।';
  }

  function write(updated) {
    localStorage.setItem(taskKey, JSON.stringify(updated));
    tasks = updated;
  }

  function update(updated, message) {
    try {
      write(updated);
    } catch {
      status.textContent = 'बदलाव सेव नहीं हुआ। ब्राउज़र की स्टोरेज जाँचें।';
      return;
    }
    render();
    changed();
    status.textContent = message;
    status.setAttribute('tabindex', '-1');
    status.focus();
  }

  function renderPatientOptions(select, profiles, placeholder) {
    const selected = select.value;
    select.replaceChildren(new Option(placeholder, ''), ...profiles.map(patient => new Option([patient.name, patient.household, patient.village, patient.id.slice(0, 6)].filter(Boolean).join(' · '), patient.id)));
    if (profiles.some(patient => patient.id === selected)) select.value = selected;
  }

  function render() {
    const profiles = patients();
    renderPatientOptions($('care-patient'), profiles, 'प्रोफ़ाइल से न जोड़ें');
    renderPatientOptions($('schedule-patient'), profiles, 'मरीज़ चुनें');
    const today = dateKey(new Date());
    const rows = [...tasks].sort((a, b) => Number(Boolean(a.done)) - Number(Boolean(b.done)) || a.date.localeCompare(b.date)).map(task => {
      const item = document.createElement('li');
      const heading = document.createElement('strong');
      heading.textContent = task.name;
      const details = document.createElement('p');
      const patient = profiles.find(profile => profile.id === task.patientId);
      const state = task.done ? (task.kind === 'incentive' ? 'भुगतान मिला' : 'पूरा हुआ') : task.date < today ? 'तारीख निकल गई' : task.date === today ? 'आज' : 'बाकी';
      details.textContent = [kinds[task.kind], patient?.name, task.date, state, task.kind === 'incentive' && money.format(task.amountPaise / 100)].filter(Boolean).join(' · ');
      const button = document.createElement('button');
      button.className = 'secondary';
      button.type = 'button';
      button.textContent = task.done ? 'फिर से बाकी करें' : task.kind === 'incentive' ? 'भुगतान मिला' : 'पूरा हुआ';
      button.setAttribute('aria-label', `${task.name} · ${button.textContent}`);
      button.addEventListener('click', () => update(tasks.map(record => record.id === task.id ? { ...record, done: !record.done } : record), 'काम अपडेट हो गया।'));
      const remove = document.createElement('button');
      remove.className = 'secondary danger';
      remove.type = 'button';
      remove.textContent = 'मिटाएँ';
      remove.setAttribute('aria-label', `${task.name} मिटाएँ`);
      remove.addEventListener('click', () => {
        if (window.confirm(`${task.name} मिटाएँ?`)) update(tasks.filter(record => record.id !== task.id), 'काम मिट गया।');
      });
      const actions = document.createElement('div');
      actions.className = 'actions';
      actions.append(button, remove);
      item.append(heading, details, actions);
      return item;
    });
    if (!rows.length) {
      const empty = document.createElement('li');
      empty.textContent = 'कोई काम दर्ज नहीं है।';
      rows.push(empty);
    }
    $('care-list').replaceChildren(...rows);
    const dueNow = tasks.filter(task => !task.done && task.kind !== 'incentive' && task.date <= today)
      .sort((a, b) => a.date.localeCompare(b.date));
    $('home-care-due').textContent = dueNow.length ? `${dueNow.length} कार्य बाकी हैं।` : 'आज कोई देखभाल कार्य बाकी नहीं है।';
    const dueRows = dueNow.map(task => {
      const row = document.createElement('li');
      const patient = profiles.find(profile => profile.id === task.patientId);
      row.textContent = [patient?.name, task.name, task.date].filter(Boolean).join(' · ');
      return row;
    });
    if (!dueRows.length) {
      const empty = document.createElement('li');
      empty.textContent = 'आज कोई देखभाल कार्य बाकी नहीं है।';
      dueRows.push(empty);
    }
    $('care-due-list').replaceChildren(...dueRows);
    const due = tasks.reduce((total, task) => total + (task.kind === 'incentive' && !task.done ? task.amountPaise : 0), 0);
    $('incentive-total').textContent = `बाकी प्रोत्साहन · ${money.format(due / 100)}`;
  }

  function updateKind() {
    const incentive = kindInput.value === 'incentive';
    $('incentive-field').hidden = !incentive;
    amountInput.required = incentive;
    amountInput.disabled = !incentive;
  }

  kindInput.addEventListener('change', updateKind);
  updateKind();
  form.addEventListener('submit', event => {
    event.preventDefault();
    const fields = new FormData(form);
    const kind = fields.get('kind');
    const name = fields.get('name').trim();
    const date = fields.get('date');
    const amountPaise = kind === 'incentive' ? Math.round(Number(fields.get('amount')) * 100) : 0;
    if (!name || !date || !Object.hasOwn(kinds, kind) || !Number.isSafeInteger(amountPaise) || (kind === 'incentive' && amountPaise < 1)) return;
    const patientId = fields.get('patient') || undefined;
    update([...tasks, { id: crypto.randomUUID(), kind, name, date, patientId, amountPaise, done: false }], 'काम सेव हो गया।');
    form.reset();
    updateKind();
  });
  $('schedule-form').addEventListener('submit', event => {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const kind = fields.get('kind');
    const patientId = fields.get('patient');
    if (!['pregnancy', 'newborn'].includes(kind) || !patients().some(patient => patient.id === patientId)) return;
    const dates = followUpDates(fields.get('reference'), fields.get('offsets'), { allowBefore: kind === 'pregnancy' });
    if (!dates.length) {
      status.textContent = 'सही तारीख और कॉमा से अलग किए गए दिन भरें। नवजात के दिन जन्म से पहले नहीं हो सकते।';
      return;
    }
    const name = kind === 'pregnancy' ? 'गर्भावस्था फ़ॉलो-अप' : 'नवजात का घर भ्रमण';
    const added = dates.filter(date => !tasks.some(task => task.date === date && task.kind === kind && task.patientId === patientId))
      .map(date => ({ id: crypto.randomUUID(), kind, name, date, patientId, amountPaise: 0, done: false }));
    if (!added.length) {
      status.textContent = 'ये तारीखें इस मरीज़ के लिए पहले से दर्ज हैं।';
      return;
    }
    update([...tasks, ...added], `${added.length} मुलाकातों की तारीखें सेव हो गईं।`);
  });
  $('calendar-form').addEventListener('submit', event => {
    event.preventDefault();
    const result = reminderCalendar(records(), tasks, new FormData(event.currentTarget).get('time'));
    if (result.count) download('asha-saathi-reminders.ics', 'text/calendar;charset=utf-8', result.text);
    $('calendar-status').textContent = result.count ? `${result.count} तारीखों की फ़ाइल तैयार है। इसे कैलेंडर में जोड़ें और सूचनाएँ जाँचें।` : 'चुने गए समय पर कोई आने वाली मुलाकात नहीं है।';
  });
  $('export-visits').addEventListener('click', () => download('asha-saathi-visits.csv', 'text/csv;charset=utf-8', visitCsv(records())));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

  return { render, tasks: () => tasks, replace: write };
}
