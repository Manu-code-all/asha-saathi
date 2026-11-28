import { categoryOf, dueThisWeek, normalize, parseVisit, visitDate } from './visits.mjs';

const $ = id => document.getElementById(id);
const storageKey = 'asha-saathi-visits-v1';
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const formatDate = new Intl.DateTimeFormat('hi-IN', { dateStyle: 'long' });
const displayDate = date => formatDate.format(new Date(`${date}T12:00:00`));
const required = {
  name: 'कृपया नाम बताइए।',
  category: 'कृपया बताइए: गर्भवती, नवजात, बच्चा या अन्य?',
  date: 'अगली मुलाकात कब है? जैसे कल या दो दिन बाद।',
};
let records = [];
let draft;
let pending;
let listening;

try {
  const stored = JSON.parse(localStorage.getItem(storageKey) || '[]');
  if (Array.isArray(stored)) records = stored.filter(record => record?.name && /^\d{4}-\d{2}-\d{2}$/.test(record.date));
} catch {
  $('status').textContent = 'पुराने रिकॉर्ड इस समय नहीं खुल सके।';
}

function say(message, spoken = message) {
  $('status').textContent = message;
  if (!window.speechSynthesis) return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(spoken);
  utterance.lang = 'hi-IN';
  speechSynthesis.speak(utterance);
}

function showDue(speak = false) {
  const lines = dueThisWeek(records).map(record => `${record.name} — ${displayDate(record.date)}`);
  if (!lines.length) lines.push('इस हफ़्ते कोई मुलाकात तय नहीं है।');
  $('list').replaceChildren(...lines.map(line => {
    const item = document.createElement('li');
    item.textContent = line;
    return item;
  }));
  if (speak) say('इस हफ़्ते की सूची नीचे है।', lines.join('। '));
}

function showDraft() {
  pending = Object.keys(required).find(field => !draft[field]);
  const lines = [
    draft.name && `नाम — ${draft.name}`,
    draft.category && `श्रेणी — ${draft.category}`,
    draft.month && `गर्भावस्था — ${draft.month} महीने`,
    draft.bp && `बीपी — ${draft.bp}`,
    draft.weight && `वज़न — ${draft.weight} किलो`,
    draft.medicine && `दवा — ${draft.medicine}`,
    draft.date && `अगली मुलाकात — ${displayDate(draft.date)}`,
  ].filter(Boolean);
  $('draft').hidden = !lines.length;
  $('draft').textContent = lines.join('\n');
  $('confirm').hidden = Boolean(pending);
  if (pending) say(required[pending]);
  else say('जानकारी सही है? सेव करने के लिए “हाँ” बोलें।', `${lines.join('। ')}। जानकारी सही है? हाँ या नहीं बोलें।`);
}

function resetDraft() {
  draft = null;
  pending = null;
  $('draft').hidden = true;
  $('confirm').hidden = true;
}

function save() {
  if (!draft || pending) return;
  const updated = [...records, draft];
  try {
    localStorage.setItem(storageKey, JSON.stringify(updated));
  } catch {
    say('सेव नहीं हुआ। फोन की स्टोरेज उपलब्ध होने पर फिर कोशिश करें।');
    return;
  }
  records = updated;
  resetDraft();
  showDue();
  say('✓ भ्रमण सेव हो गया।');
}

function handle(raw) {
  raw = raw.trim();
  if (!raw) return;
  $('transcript').textContent = `सुना या लिखा गया — ${raw}`;
  const text = normalize(raw).replace(/[.!?।,]+$/g, '');
  if (/(इस\s*(?:हफ|हफ़|सप्ताह)|is h[au]ft|this week)/.test(text)) return showDue(true);
  if (draft && /^(नहीं|नही|nahi|गलत|no)$/.test(text)) {
    resetDraft();
    return say('ठीक है। भ्रमण की जानकारी फिर से बोलें।');
  }
  if (!draft) draft = parseVisit(raw);
  else if (pending === 'name') {
    if (/^[\p{L}\p{M} .'-]{2,80}$/u.test(text) && !/^(हाँ|हां|haan|जी)$/.test(text)) draft.name = raw;
  } else if (pending === 'category') draft.category = categoryOf(text);
  else if (pending === 'date') draft.date = visitDate(text);
  else if (/^(हाँ|हां|haan|han|जी|ji|ठीक है|theek hai|yes)$/.test(text)) return save();
  showDraft();
}

$('typed').addEventListener('submit', event => {
  event.preventDefault();
  handle($('input').value);
  $('input').value = '';
});
$('save').addEventListener('click', save);
$('cancel').addEventListener('click', () => {
  resetDraft();
  say('भ्रमण की जानकारी फिर से बोलें।');
});
$('due').addEventListener('click', () => showDue(true));
$('mic').addEventListener('click', () => {
  if (listening) return listening.stop();
  if (!Recognition) return say('इस ब्राउज़र में माइक उपलब्ध नहीं है। लिखकर जारी रखें।');
  if (navigator.onLine === false) return say('इंटरनेट उपलब्ध नहीं है। लिखकर जारी रखें।');
  window.speechSynthesis?.cancel();
  const recognition = new Recognition();
  recognition.lang = 'hi-IN';
  recognition.interimResults = true;
  recognition.onstart = () => {
    $('mic').textContent = 'सुनना बंद करें';
    $('status').textContent = 'सुन रहे हैं…';
  };
  recognition.onresult = event => {
    const latest = event.results[event.resultIndex];
    if (latest.isFinal && latest[0].confidence > 0 && latest[0].confidence < 0.6) {
      say('आवाज़ साफ़ नहीं आई। फिर बोलें या लिखकर जारी रखें।');
    } else if (latest.isFinal) handle(latest[0].transcript);
    else $('transcript').textContent = latest[0].transcript;
  };
  recognition.onerror = event => {
    if (event.error === 'not-allowed') say('माइक की अनुमति नहीं मिली। लिखकर जारी रखें।');
    else say('आवाज़ नहीं मिली। फिर बोलें या लिखकर जारी रखें।');
  };
  recognition.onend = () => {
    listening = null;
    $('mic').textContent = '🎙 बोलें';
    if ($('status').textContent === 'सुन रहे हैं…') $('status').textContent = 'फिर से बोलने के लिए माइक दबाएँ।';
  };
  try {
    recognition.start();
    listening = recognition;
  } catch {
    say('माइक शुरू नहीं हुआ। लिखकर जारी रखें।');
  }
});
showDue();
