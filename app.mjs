import { categoryOf, dateKey, dueThisWeek, invalidMeasurement, normalize, parseVisit, patientName, treatments, visitDate, visitMeasurements } from './visits.mjs';
import { mountWorkspace } from './workspace.mjs';
import { mountSync } from './sync.mjs';
import { mountCare } from './care.mjs';

const $ = id => document.getElementById(id);
const storageKey = 'asha-saathi-visits-v1';
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const formatDate = new Intl.DateTimeFormat('hi-IN', { dateStyle: 'long' });
const displayDate = date => formatDate.format(new Date(`${date}T12:00:00`));
const required = {
  name: 'कृपया नाम बताइए।',
  category: 'कृपया बताइए: गर्भवती, प्रसूता, नवजात, बच्चा या अन्य?',
  date: 'अगली मुलाकात कब है? जैसे कल या दो दिन बाद।',
};
const measurementQuestions = {
  month: 'गर्भावस्था का महीना 1 से 9 के बीच बताइए।',
  weight: 'वज़न 0.5 से 120 किलो के बीच फिर से बताइए।',
  bp: 'बीपी फिर से बताइए। ऊपर का नंबर 60 से 250 के बीच होना चाहिए।',
};
let records = [];
let draft;
let pending;
let listening;
let correcting = false;
let startedAt;
let turnStartedAt;
let replacement;
let allowDuplicate = false;
let unreadable = [];
let workspace;
let care;
let sync;
const speech = window.speechSynthesis;
let hindiVoice;
function loadVoice() {
  hindiVoice = speech?.getVoices().find(candidate => /^hi(?:[-_]|$)/i.test(candidate.lang));
  if (hindiVoice) $('voice-note').hidden = true;
}
speech?.addEventListener('voiceschanged', loadVoice);
loadVoice();

try {
  const stored = JSON.parse(localStorage.getItem(storageKey) || '[]');
  if (Array.isArray(stored)) {
    for (const record of stored) {
      if (record?.name && /^\d{4}-\d{2}-\d{2}$/.test(record.date)) records.push(record);
      else unreadable.push(record);
    }
  }
} catch {
  $('status').textContent = 'पुराने रिकॉर्ड इस समय नहीं खुल सके।';
}

function say(message, spoken = message) {
  $('status').textContent = message;
  $('voice-note').hidden = Boolean(hindiVoice);
  if (!speech) return;
  const utterance = new SpeechSynthesisUtterance(spoken);
  utterance.lang = 'hi-IN';
  if (hindiVoice) utterance.voice = hindiVoice;
  utterance.onerror = event => {
    if (event.error !== 'interrupted' && event.error !== 'canceled') $('voice-note').hidden = false;
  };
  speech.speak(utterance);
}

function fillList(id, lines) {
  $(id).replaceChildren(...lines.map(line => {
    const item = document.createElement('li');
    item.textContent = line;
    return item;
  }));
}

function persist(updated, notify = true) {
  try {
    localStorage.setItem(storageKey, JSON.stringify([...updated, ...unreadable]));
  } catch {
    say('बदलाव सेव नहीं हुआ। फोन की स्टोरेज जाँचें।');
    return false;
  }
  records = updated;
  if (notify) sync?.changed();
  return true;
}

function recordRow(record, action, callback) {
  const item = document.createElement('li');
  item.className = 'record-row';
  item.textContent = `${record.name} — ${displayDate(record.date)}${record.done ? ' — पूरा हुआ' : ''} `;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'secondary';
  button.textContent = action;
  button.setAttribute('aria-label', `${action}: ${record.name}, ${displayDate(record.date)}`);
  button.addEventListener('click', () => {
    if (callback()) {
      showDue();
      $(action === 'मिटाएँ' ? 'records-title' : 'visits-title').focus();
    }
  });
  item.append(button);
  return item;
}

function showDue(query) {
  const { due, next, overdue } = dueThisWeek(records);
  const doneRow = record => recordRow(record, 'पूरा हुआ', () => persist(records.map(entry => entry === record ? {...entry, done: true} : entry)));
  const visitLabel = record => `${record.name} — ${displayDate(record.date)}`;
  const nextVisit = due[0] || next;
  $('next-summary').textContent = nextVisit ? visitLabel(nextVisit) : 'कोई अगली मुलाकात तय नहीं है।';
  $('week-summary').textContent = due.length ? `${due.length} मुलाकातें तय हैं।` : 'इस हफ़्ते कोई मुलाकात तय नहीं है।';
  $('overdue-summary').hidden = !overdue.length;
  $('overdue-summary').textContent = `${overdue.length} छूटी हुई मुलाकातें देखें`;
  const week = query === 'today' ? due.filter(record => record.date === dateKey(new Date())) : due;
  $('due-title').textContent = query === 'today' ? 'आज की मुलाकातें' : 'इस हफ़्ते की मुलाकातें';
  const empty = query === 'today' ? 'आज कोई मुलाकात तय नहीं है।' : 'इस हफ़्ते कोई मुलाकात तय नहीं है।';
  const lines = week.length ? week.map(visitLabel) : [empty];
  if (week.length) $('list').replaceChildren(...week.map(doneRow));
  else fillList('list', lines);
  if (next && query !== 'today') {
    const row = doneRow(next);
    row.prepend('इस हफ़्ते के बाद अगली मुलाकात — ');
    $('list').append(row);
    lines.push(`इस हफ़्ते के बाद अगली मुलाकात — ${visitLabel(next)}`);
  }
  if (overdue.length) $('overdue').replaceChildren(...overdue.map(doneRow));
  else fillList('overdue', ['कोई छूटी हुई मुलाकात नहीं है।']);
  if (records.length) $('all-records').replaceChildren(...records.map(record => recordRow(record, 'मिटाएँ', () => window.confirm(`${record.name} का रिकॉर्ड मिटाएँ?`) && persist(records.filter(entry => entry !== record)))));
  else fillList('all-records', ['कोई रिकॉर्ड सेव नहीं है।']);
  if (query === 'overdue') say('छूटी हुई मुलाकातों की सूची नीचे है।', overdue.length ? overdue.map(visitLabel).join('। ') : 'कोई छूटी हुई मुलाकात नहीं है।');
  else if (query) say(query === 'today' ? 'आज की सूची नीचे है।' : 'इस हफ़्ते की सूची नीचे है।', lines.join('। '));
  if (query && window.location && window.location.hash !== '#visits') window.location.hash = 'visits';
  workspace?.render();
}

function showDraft(prefix = '') {
  pending = Object.keys(measurementQuestions).find(field => invalidMeasurement(field, draft[field]))
    || Object.keys(required).find(field => !draft[field]);
  const lines = [
    draft.name && `नाम — ${draft.name}`,
    draft.category && `श्रेणी — ${draft.category}`,
    draft.month && `गर्भावस्था — ${draft.month} महीने`,
    draft.pregnancyWeeks && `गर्भावस्था — ${draft.pregnancyWeeks} हफ़्ते`,
    draft.bp && `बीपी — ${draft.bp}`,
    draft.weight && `वज़न — ${draft.weight} किलो`,
    draft.medicine && `दवा — ${draft.medicine}`,
    draft.date && `अगली मुलाकात — ${displayDate(draft.date)}`,
  ].filter(Boolean);
  $('draft').hidden = !lines.length;
  $('review').hidden = false;
  workspace?.updateDraft(draft);
  $('review').className = measurementQuestions[pending] ? 'panel review needs-review' : 'panel review';
  $('draft').textContent = lines.join('\n');
  if (draft.raw) $('draft').textContent += `\nनोट्स — ${draft.raw}`;
  $('confirm').hidden = Boolean(pending || correcting || replacement || allowDuplicate);
  $('decision').hidden = !(replacement || allowDuplicate);
  $('accept-decision').textContent = replacement ? 'नया भ्रमण शुरू करें' : 'दूसरा भ्रमण सेव करें';
  $('reject-decision').textContent = replacement ? 'पुराना ड्राफ्ट रखें' : 'समीक्षा पर लौटें';
  $('discard').hidden = false;
  if (replacement) say(`${replacement.visit.name} का नया भ्रमण शुरू करें? हाँ या नहीं बोलें।`);
  else if (allowDuplicate) say('इस नाम और तारीख का रिकॉर्ड है। दूसरा भ्रमण सेव करना है? हाँ या नहीं बोलें।');
  else if (correcting) say(`${prefix}क्या बदलना है? सुधार बोलें, या समीक्षा पर लौटने के लिए “हाँ” बोलें।`);
  else if (pending) say(`${prefix}${measurementQuestions[pending] ? `${measurementQuestions[pending]} छोड़ने के लिए “पता नहीं” बोलें।` : required[pending]}`);
  else say('जानकारी सही है? सेव करने के लिए “हाँ” बोलें।', `${lines.join('। ')}। जानकारी सही है? हाँ या नहीं बोलें।`);
}

function resetDraft() {
  draft = null;
  pending = null;
  correcting = false;
  startedAt = undefined;
  replacement = undefined;
  allowDuplicate = false;
  $('draft').hidden = true;
  $('review').hidden = true;
  workspace?.updateDraft(null);
  $('confirm').hidden = true;
  $('discard').hidden = true;
  $('decision').hidden = true;
}

function save(duplicateConfirmed = false) {
  if (!draft || pending || correcting || replacement) return;
  if (workspace?.needsPatientChoice()) {
    say('इस नाम के एक से ज़्यादा प्रोफ़ाइल हैं। पहले सही मरीज़ चुनें।');
    $('visit-patient').focus();
    return;
  }
  const patientId = workspace?.patientId();
  const samePatient = record => record.patientId || patientId ? record.patientId === patientId : normalize(record.name) === normalize(draft.name);
  if (duplicateConfirmed !== true && records.some(record => samePatient(record) && record.date === draft.date)) {
    allowDuplicate = true;
    showDraft();
    return;
  }
  const savedAt = Date.now();
  const updated = records.map(record => samePatient(record) && !record.done ? {...record, done: true} : record);
  if (!persist([...updated, {...draft, patientId, recordedAt: new Date(savedAt).toISOString(), entryDurationMs: savedAt - startedAt}])) return;
  resetDraft();
  showDue();
  say('✓ भ्रमण सेव हो गया।');
  $('status').focus();
}

function correct(text) {
  const date = visitDate(text);
  const changes = date && /^\d{1,2}\/\d{1,2}$/.test(text) ? {} : visitMeasurements(text, draft.category);
  if (date && !Object.keys(changes).length) changes.date = date;
  const changedTreatments = Object.entries(treatments(text));
  if (changedTreatments.length) {
    const medicines = new Set(draft.medicine?.split(', ').filter(Boolean));
    for (const [name, given] of changedTreatments) {
      if (given) medicines.add(name);
      else medicines.delete(name);
    }
    changes.medicine = [...medicines].join(', ');
  }
  const name = text.match(/(?:^|\s)(?:नाम|name)\s+([\p{L}\p{M} .'-]{2,80})$/u);
  if (name) changes.name = name[1];
  const category = /^(?:श्रेणी|category)\s+/.test(text) && categoryOf(text);
  if (category) changes.category = category;
  if (!Object.keys(changes).length) return false;
  Object.assign(draft, changes);
  if (draft.category !== 'गर्भवती') {
    delete draft.month;
    delete draft.pregnancyWeeks;
  }
  if (draft.raw) draft.raw += `\nसुधार: ${text}`;
  correcting = false;
  return true;
}

function discard() {
  resetDraft();
  $('transcript').textContent = '';
  $('input').value = '';
  say('नया भ्रमण दर्ज करने के लिए बोलें या लिखें।');
  $('status').focus();
}

function acceptDecision() {
  if (replacement) {
    ({visit: draft, startedAt} = replacement);
    replacement = undefined;
    correcting = false;
    showDraft();
  } else if (allowDuplicate) save(true);
}

function rejectDecision() {
  replacement = undefined;
  allowDuplicate = false;
  showDraft();
}

function handle(raw, inputStartedAt = Date.now()) {
  raw = raw.trim();
  if (!raw) return;
  $('transcript').textContent = `सुना या लिखा गया — ${raw}`;
  const text = normalize(raw).replace(/[.!?।,]+$/g, '');
  if (/^(?:रद्द(?:\s+(?:करो|करें|कर दो))?|फिर से(?:\s+दर्ज करें)?|नया भ्रमण|cancel|start over)$/.test(text)) return discard();
  if (/^(?:इस\s*(?:हफ्ते|हफ़्ते|सप्ताह)\s+(?:किसकी|किसका|कौन)|is h[au]fte\s+kis|who.*this week)/.test(text)) return showDue('week');
  if (/^आज\s+(?:किसकी|किसका|कौन)|^आज की मुलाकातें/.test(text)) return showDue('today');
  if (/^(?:कौन सी\s+)?छूटी हुई मुलाकात/.test(text)) return showDue('overdue');
  const rejection = text.match(/^(?:नहीं|नही|nahi|ना|रुको|गलत|बदलो|no)(?:[\s,।]+(.*)|$)/);
  const yes = /^(?:हाँ|हां|हा|haan|han|जी|ji|जी हाँ|हाँ जी|सही है|सेव करो|ठीक|ठीक है|theek hai|बिल्कुल|yes)$/.test(text);
  const skip = /^(?:छोड़ें|स्किप|skip|पता नहीं)$/.test(text);
  if (replacement || allowDuplicate) {
    if (yes) return acceptDecision();
    if (rejection) return rejectDecision();
    return showDraft();
  }
  const candidate = !rejection && !yes ? parseVisit(raw) : null;
  if (!draft) {
    if (!candidate || !(candidate.name || candidate.category || candidate.date)) return say('समझ नहीं आया। नाम और भ्रमण की जानकारी बोलें।');
    draft = candidate;
    startedAt = inputStartedAt;
    correcting = false;
    return showDraft();
  }
  if (candidate?.name && draft.name && normalize(candidate.name) !== normalize(draft.name) && !/^(?:नाम|श्रेणी|category|name)\s/.test(text)) {
    replacement = {visit: candidate, startedAt: inputStartedAt};
    return showDraft();
  }
  if (correcting && yes) correcting = false;
  else if (correcting && skip) {
    if (measurementQuestions[pending]) delete draft[pending];
    correcting = false;
  }
  else if (rejection || correcting) {
    correcting = true;
    const change = rejection ? rejection[1] || '' : text;
    if (change && !correct(change)) return showDraft('सुधार समझ नहीं आया। ');
  } else if (!pending && yes) return save();
  else if (!pending && candidate?.name && candidate.date && normalize(candidate.name) === normalize(draft.name)) {
    correct(text);
  }
  else if (pending && !yes) {
    if (skip && measurementQuestions[pending]) delete draft[pending];
    const name = candidate?.name || (pending === 'name' && !candidate?.category && !candidate?.date ? patientName(raw) : '');
    if (!draft.name && name) draft.name = name;
    if (!draft.category && candidate?.category) {
      draft.category = candidate.category;
      Object.assign(draft, visitMeasurements(draft.raw, draft.category));
    }
    const measurements = pending === 'date' && candidate?.date && /^\d{1,2}\/\d{1,2}$/.test(text) ? {} : visitMeasurements(text, draft.category);
    for (const [field, value] of Object.entries(measurements)) {
      if (field === pending || draft[field] === undefined) draft[field] = value;
    }
    if (!draft.date && candidate?.date) draft.date = candidate.date;
    if (candidate?.medicine) draft.medicine = [...new Set([...(draft.medicine || '').split(', ').filter(Boolean), ...candidate.medicine.split(', ')])].join(', ');
    draft.raw += `\n${raw}`;
  }
  showDraft();
}

$('typed').addEventListener('submit', event => {
  event.preventDefault();
  handle($('input').value);
  $('input').value = '';
});
$('save').addEventListener('click', save);
$('discard').addEventListener('click', discard);
$('accept-decision').addEventListener('click', acceptDecision);
$('reject-decision').addEventListener('click', rejectDecision);
$('cancel').addEventListener('click', () => {
  correcting = true;
  showDraft();
});
$('clear-records').addEventListener('click', () => {
  if (!window.confirm('इस ब्राउज़र के भ्रमण, प्रोफ़ाइल और काम मिटाएँ? सर्वर की कॉपी बनी रहेगी और अपने आप सिंक बंद होगा।')) return;
  try {
    sync?.pauseForDeviceClear();
    workspace?.clearPatients();
    care?.replace([]);
    localStorage.removeItem(storageKey);
  } catch {
    say('रिकॉर्ड मिट नहीं सके। फिर कोशिश करें।');
    return;
  }
  records = [];
  unreadable = [];
  care?.render();
  resetDraft();
  $('transcript').textContent = '';
  $('input').value = '';
  showDue();
  say('सभी रिकॉर्ड मिटा दिए गए।');
});
$('due').addEventListener('click', () => showDue('week'));
$('mic').addEventListener('click', () => {
  if (listening) return listening.stop();
  if (!Recognition) return say('इस ब्राउज़र में माइक उपलब्ध नहीं है। लिखकर जारी रखें।');
  if (navigator.onLine === false) return say('इंटरनेट उपलब्ध नहीं है। लिखकर जारी रखें।');
  window.speechSynthesis?.cancel();
  const recognition = new Recognition();
  recognition.lang = 'hi-IN';
  recognition.interimResults = true;
  recognition.onstart = () => {
    $('mic-label').textContent = 'सुनना बंद करें';
    $('mic').setAttribute('aria-pressed', 'true');
    $('status').textContent = 'सुन रहे हैं…';
  };
  recognition.onresult = event => {
    const latest = event.results[event.resultIndex];
    if (latest.isFinal && latest[0].confidence > 0 && latest[0].confidence < 0.6) {
      $('transcript').textContent = `सुना गया — ${latest[0].transcript}`;
      say('आवाज़ साफ़ नहीं आई। फिर बोलें या लिखकर जारी रखें।');
    } else if (latest.isFinal) handle(latest[0].transcript, turnStartedAt);
    else if (!latest.isFinal) $('status').textContent = 'सुन रहे हैं…';
  };
  recognition.onerror = event => {
    if (event.error === 'not-allowed') say('माइक की अनुमति नहीं मिली। लिखकर जारी रखें।');
    else if (event.error === 'network') say('आवाज़ सेवा से संपर्क नहीं हुआ। इंटरनेट जाँचें या लिखकर जारी रखें।');
    else say('आवाज़ नहीं मिली। फिर बोलें या लिखकर जारी रखें।');
  };
  recognition.onend = () => {
    listening = null;
    $('mic-label').textContent = 'बोलें';
    $('mic').setAttribute('aria-pressed', 'false');
    if ($('status').textContent === 'सुन रहे हैं…') $('status').textContent = 'फिर से बोलने के लिए माइक दबाएँ।';
  };
  try {
    turnStartedAt = Date.now();
    recognition.start();
    listening = recognition;
  } catch {
    say('माइक शुरू नहीं हुआ। लिखकर जारी रखें।');
  }
});

function updateNavigation() {
  const tabs = [...document.querySelectorAll('.bottom-nav a')];
  const hash = window.location.hash;
  const active = tabs.find(tab => tab.hash === hash) || (hash && document.getElementById(hash.slice(1))?.classList.contains('screen') ? tabs.at(-1) : tabs[0]);
  for (const tab of tabs) {
    if (tab === active) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
}

if (window.location) {
  workspace = mountWorkspace({
    getRecords: () => records,
    patientsChanged() {
      care?.render();
      sync?.changed();
    },
    saveRecords(updated) {
      if (!persist(updated)) return false;
      showDue();
      return true;
    },
    announce() {
      const sample = 'नमस्ते। यह आशा साथी की हिंदी आवाज़ है।';
      say(sample);
      $('language-status').textContent = hindiVoice ? sample : `${sample} अगर आवाज़ न आए तो फ़ोन की हिंदी आवाज़ सेटिंग जाँचें।`;
    },
  });
  care = mountCare({ patients: workspace.patients, records: () => records, changed: () => sync?.changed() });
  care.render();
  sync = mountSync({
    getWorkspace: () => ({ patients: workspace.patients(), records, tasks: care.tasks() }),
    replaceWorkspace(result) {
      const previousPatients = workspace.patients();
      const previousTasks = care.tasks();
      try {
        workspace.replacePatients(result.patients);
        care.replace(result.tasks);
        if (!persist(result.records, false)) throw new Error('local_write_failed');
      } catch (error) {
        workspace.replacePatients(previousPatients);
        care.replace(previousTasks);
        throw error;
      }
      care.render();
      showDue();
    },
    hasDraft: () => Boolean(draft),
  });
  window.addEventListener('hashchange', updateNavigation);
  updateNavigation();
}
showDue();
