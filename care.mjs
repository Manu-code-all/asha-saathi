import { dateKey } from './visits.mjs';

const taskKey = 'asha-saathi-care-v1';
const kinds = { pregnancy: 'गर्भावस्था', newborn: 'नवजात', immunization: 'टीकाकरण', tb: 'टीबी', incentive: 'प्रोत्साहन' };
const money = new Intl.NumberFormat('hi-IN', { style: 'currency', currency: 'INR' });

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

  function render() {
    const profiles = patients();
    const select = $('care-patient');
    const selected = select.value;
    select.replaceChildren(new Option('प्रोफ़ाइल से न जोड़ें', ''), ...profiles.map(patient => new Option([patient.name, patient.household, patient.village, patient.id.slice(0, 6)].filter(Boolean).join(' · '), patient.id)));
    if (profiles.some(patient => patient.id === selected)) select.value = selected;
    const today = dateKey(new Date());
    const rows = [...tasks].sort((a, b) => Number(Boolean(a.done)) - Number(Boolean(b.done)) || a.date.localeCompare(b.date)).map(task => {
      const item = document.createElement('li');
      const heading = document.createElement('strong');
      heading.textContent = task.name;
      const details = document.createElement('p');
      const patient = profiles.find(profile => profile.id === task.patientId);
      const state = task.done ? (task.kind === 'incentive' ? 'भुगतान मिला' : 'पूरा हुआ') : task.date < today ? 'तारीख निकल गई' : 'बाकी';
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
  $('export-visits').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([visitCsv(records())], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'asha-saathi-visits.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  return { render, tasks: () => tasks, replace: write };
}
