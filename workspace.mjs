import { dateKey, normalize } from './visits.mjs';

const patientKey = 'asha-saathi-patients-v1';
const formatDate = new Intl.DateTimeFormat('hi-IN', { dateStyle: 'medium' });
const displayDate = date => formatDate.format(new Date(`${date}T12:00:00`));

export function mountWorkspace({ getRecords, saveRecords, announce, patientsChanged }) {
  const $ = id => document.getElementById(id);
  let patients = [];
  let selectedHistory;
  let linkedDraft;
  let linkedName;
  let matchCount = 0;
  try {
    const stored = JSON.parse(localStorage.getItem(patientKey) || '[]');
    if (Array.isArray(stored)) patients = stored.filter(patient => patient?.id && typeof patient.name === 'string');
  } catch {
    $('patient-status').textContent = 'पुराने प्रोफ़ाइल नहीं खुल सके।';
  }

  function list(id, rows, empty) {
    if (!rows.length) {
      const item = document.createElement('li');
      item.textContent = empty;
      rows = [item];
    }
    $(id).replaceChildren(...rows);
  }

  function renderHistory() {
    const patient = patients.find(entry => entry.id === selectedHistory);
    $('patient-history').hidden = !patient;
    if (!patient) return;
    $('history-title').textContent = `${patient.name} · भ्रमण का इतिहास`;
    const sameName = patients.filter(entry => normalize(entry.name) === normalize(patient.name));
    const recent = getRecords().filter(record => record.patientId === patient.id || (!record.patientId && sameName.length === 1 && normalize(record.name) === normalize(patient.name)));
    const rows = [...recent].reverse().map(record => {
      const row = document.createElement('li');
      row.textContent = [record.category, `अगली मुलाकात ${displayDate(record.date)}`, record.done && 'पूरा हुआ', record.weight && `${record.weight} किलो`, record.bp && `बीपी ${record.bp}`].filter(Boolean).join(' · ');
      return row;
    });
    list('history-list', rows, 'इस मरीज़ का कोई भ्रमण अभी सेव नहीं है।');
  }

  function renderPatients() {
    const query = normalize($('patient-search').value);
    const rows = patients.filter(patient => normalize([patient.name, patient.household, patient.village].filter(Boolean).join(' ')).includes(query)).map(patient => {
      const row = document.createElement('li');
      row.className = 'record-row';
      const description = document.createElement('span');
      description.textContent = [patient.name, patient.household, patient.village].filter(Boolean).join(' · ');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary';
      button.textContent = 'इतिहास देखें';
      button.setAttribute('aria-label', `${patient.name} का इतिहास देखें`);
      button.addEventListener('click', () => {
        selectedHistory = patient.id;
        renderHistory();
        $('history-title').focus();
      });
      row.append(description, button);
      return row;
    });
    list('patient-list', rows, query ? 'कोई मरीज़ नहीं मिला।' : 'अभी कोई प्रोफ़ाइल नहीं है।');
    renderHistory();
  }

  function updateDraft(draft) {
    const select = $('visit-patient');
    const name = draft?.name && normalize(draft.name);
    const matches = name ? patients.filter(patient => normalize(patient.name) === name) : [];
    const previous = draft === linkedDraft && name === linkedName ? select.value : undefined;
    linkedDraft = draft;
    linkedName = name;
    matchCount = matches.length;
    $('patient-link').hidden = !matches.length;
    const options = [new Option(matches.length > 1 ? 'सही मरीज़ का प्रोफ़ाइल चुनें' : 'प्रोफ़ाइल से न जोड़ें', '')];
    for (const patient of matches) {
      const label = [patient.name, patient.household, patient.village, patient.id.slice(0, 6)].filter(Boolean).join(' · ');
      options.push(new Option(label, patient.id));
    }
    select.replaceChildren(...options);
    const keep = previous === '' || matches.some(patient => patient.id === previous);
    select.value = keep ? previous : (matches.length === 1 ? matches[0].id : '');
  }

  function renderReminders() {
    const minimum = dateKey(new Date());
    const current = getRecords();
    const open = current.filter(record => !record.done).sort((a, b) => a.date.localeCompare(b.date));
    const rows = open.map(record => {
      const row = document.createElement('li');
      const form = document.createElement('form');
      form.className = 'fields';
      const label = document.createElement('label');
      label.className = 'field';
      label.textContent = `${record.name} · ${displayDate(record.date)}`;
      const date = document.createElement('input');
      date.type = 'date';
      date.min = minimum;
      date.value = record.date >= minimum ? record.date : minimum;
      date.required = true;
      date.setAttribute('aria-label', `${record.name} की नई तारीख`);
      const button = document.createElement('button');
      button.type = 'submit';
      button.className = 'secondary';
      button.textContent = 'नई तारीख सेव करें';
      label.append(date);
      form.append(label, button);
      form.addEventListener('submit', event => {
        event.preventDefault();
        if (!date.value || date.value < dateKey(new Date())) return;
        if (saveRecords(getRecords().map(entry => entry === record ? { ...entry, date: date.value } : entry))) {
          $('reminder-status').textContent = `${record.name} की नई तारीख ${displayDate(date.value)} है।`;
          $('reminder-status').setAttribute('tabindex', '-1');
          $('reminder-status').focus();
        }
      });
      row.append(form);
      return row;
    });
    list('reminder-list', rows, 'कोई खुली मुलाकात नहीं है।');
  }

  function renderMetrics() {
    const visits = getRecords();
    const completed = visits.filter(record => record.done).length;
    const timed = visits.filter(record => Number.isFinite(record.entryDurationMs) && record.entryDurationMs >= 0);
    const latest = timed.at(-1);
    const metrics = (id, entries) => {
      const parts = entries.flatMap(([title, value]) => {
        const label = document.createElement('dt');
        const data = document.createElement('dd');
        label.textContent = title;
        data.textContent = value;
        return [label, data];
      });
      $(id).replaceChildren(...parts);
    };
    metrics('report-metrics', [['सेव भ्रमण', visits.length], ['खुली मुलाकातें', visits.length - completed], ['बंद मुलाकातें', completed]]);
    metrics('pilot-metrics', [['समय दर्ज हुए भ्रमण', timed.length], ['आखिरी दर्ज करने का समय', latest ? `${Math.round(latest.entryDurationMs / 1000)} सेकंड` : 'अभी आँकड़ा उपलब्ध नहीं है']]);
    $('device-record-count').textContent = `इस ब्राउज़र में ${visits.length} भ्रमण सेव हैं।`;
  }

  function updateConnection() {
    $('connection-status').textContent = navigator.onLine ? 'इंटरनेट उपलब्ध है।' : 'इंटरनेट उपलब्ध नहीं है। लिखकर रिकॉर्ड दर्ज करें।';
  }

  function replacePatients(updated) {
    localStorage.setItem(patientKey, JSON.stringify(updated));
    patients = updated;
  }

  $('patient-search').addEventListener('input', renderPatients);
  $('patient-form').addEventListener('submit', event => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const patient = { id: crypto.randomUUID(), name: fields.get('name').trim(), household: fields.get('household').trim(), village: fields.get('village').trim() };
    if (!patient.name) return;
    const updated = [...patients, patient];
    try {
      replacePatients(updated);
    } catch {
      $('patient-status').textContent = 'प्रोफ़ाइल सेव नहीं हुई। ब्राउज़र की स्टोरेज जाँचें।';
      return;
    }
    event.currentTarget.reset();
    $('patient-editor').open = false;
    $('patient-search').value = '';
    $('patient-status').textContent = 'मरीज़ की प्रोफ़ाइल सेव हो गई।';
    renderPatients();
    updateDraft(linkedDraft);
    patientsChanged();
  });
  $('test-hindi').addEventListener('click', () => announce());
  window.addEventListener('online', updateConnection);
  window.addEventListener('offline', updateConnection);
  updateConnection();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(() => {
      $('offline-status').textContent = 'ऐप इस डिवाइस पर ऑफ़लाइन खुल सकता है। इंटरनेट न हो तो लिखकर भ्रमण दर्ज करें।';
    }).catch(() => {});
  }

  return {
    render() { renderPatients(); renderReminders(); renderMetrics(); },
    updateDraft,
    patientId: () => $('visit-patient').value || undefined,
    needsPatientChoice: () => matchCount > 1 && !$('visit-patient').value,
    patients: () => patients,
    replacePatients,
    clearPatients() {
      localStorage.removeItem(patientKey);
      patients = [];
      selectedHistory = undefined;
    },
  };
}
