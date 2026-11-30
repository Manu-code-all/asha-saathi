import { invalidMeasurement, visitFieldValue } from './visits.mjs';

const prompts = {
  name: ['1. मरीज़ का नाम', 'सिर्फ़ नाम बोलिए'],
  pregnant: ['2. क्या गर्भवती हैं?', 'सिर्फ़ हाँ या नहीं बोलिए'],
  month: ['3. कितने महीने?', 'सिर्फ़ महीने बोलिए'],
  iron: ['5. आयरन गोली दी?', 'सिर्फ़ हाँ या नहीं बोलिए'],
  date: ['6. अगली मुलाकात कब?', 'सिर्फ़ तारीख बोलिए'],
};
const ordered = ['name', 'pregnant', 'month', 'bp', 'iron', 'date'];
const choices = ['pregnant', 'bp', 'iron'];

export function mountRecordForm({ canListen, listen, openReview, messages }) {
  const $ = id => document.getElementById(id);
  const form = $('visit-form');
  const sheet = $('field-listening');
  const confirm = $('listen-accept');
  const retry = $('listen-again');
  const showTyping = $('visit-typed-choices');
  const selected = {};
  let firstInteraction;
  let field;
  let microphone;
  let stop;
  let heard;

  const trackStart = () => { firstInteraction ??= Date.now(); };
  const textInput = key => $(choices.includes(key) ? `visit-text-${key}` : `visit-${key}`);
  const chips = key => [...form.querySelectorAll(`[data-choice="${key}"]`)];
  const showMonths = () => { $('visit-month-field').hidden = selected.pregnant !== 'yes'; };

  function selectChoice(key, value) {
    selected[key] = value;
    for (const chip of chips(key)) chip.setAttribute('aria-pressed', String(chip.dataset.value === value));
    if (key === 'pregnant') {
      if (value !== 'yes') {
        textInput('month').value = '';
        showError('month', '');
      }
      showMonths();
    }
  }

  function showError(key, message) {
    const error = $(`visit-error-${key}`);
    error.textContent = message;
    error.hidden = !message;
    for (const element of [textInput(key), ...chips(key)]) {
      if (message) {
        element.setAttribute('aria-invalid', 'true');
        element.setAttribute('aria-describedby', error.id);
      } else {
        element.removeAttribute('aria-invalid');
        element.removeAttribute('aria-describedby');
      }
    }
  }

  function focusField(key) {
    if (choices.includes(key) && !showTyping.open) (chips(key)[0]).focus();
    else textInput(key).focus();
  }

  for (const chip of form.querySelectorAll('[data-choice]')) {
    chip.addEventListener('click', () => {
      const key = chip.dataset.choice;
      trackStart();
      textInput(key).value = '';
      selectChoice(key, chip.dataset.value);
      showError(key, '');
    });
  }
  for (const key of ordered) {
    textInput(key).addEventListener('input', () => {
      trackStart();
      showError(key, '');
      if (choices.includes(key)) {
        const value = visitFieldValue(key, textInput(key).value);
        if (value !== undefined) selectChoice(key, value);
      }
    });
  }
  form.addEventListener('pointerdown', event => {
    if (event.target.closest('input, button, summary')) trackStart();
  });

  function listenToField() {
    stop?.();
    heard = undefined;
    confirm.disabled = true;
    $('listening-transcript').textContent = '';
    $('listening-status').textContent = 'सुन रहा हूँ…';
    stop = listen({
      transcript(raw) { $('listening-transcript').textContent = raw; },
      answer(raw) {
        const value = visitFieldValue(field, raw);
        if (value === undefined || invalidMeasurement(field, value)) {
          $('listening-status').textContent = messages[field];
          return;
        }
        heard = { raw, value };
        confirm.disabled = false;
        $('listening-status').textContent = 'सुना गया';
      },
      error(message) { $('listening-status').textContent = message; },
      end() {
        if (!heard && $('listening-status').textContent === 'सुन रहा हूँ…') $('listening-status').textContent = 'आवाज़ नहीं मिली। फिर बोलें या लिखकर जारी रखें।';
      },
    });
  }

  const microphones = [...form.querySelectorAll('[data-listen]')];
  for (const button of microphones) {
    button.addEventListener('click', () => {
      trackStart();
      field = button.dataset.listen;
      microphone = button;
      [$('listening-field').textContent, $('listening-title').textContent] = prompts[field];
      sheet.showModal();
      listenToField();
    });
  }
  function updateMicrophones() {
    const available = canListen();
    for (const button of microphones) button.hidden = !available;
    $('visit-hint').textContent = available ? 'हर बॉक्स के पास माइक दबाएँ और सिर्फ़ वही बोलें।' : 'लिखकर जारी रखें';
  }
  updateMicrophones();
  window.addEventListener('online', updateMicrophones);
  window.addEventListener('offline', updateMicrophones);
  retry.addEventListener('click', listenToField);
  sheet.addEventListener('cancel', () => stop?.());
  sheet.addEventListener('close', () => { if (!sheet.open) stop?.(); });
  confirm.addEventListener('click', () => {
    if (!heard) return;
    if (choices.includes(field)) {
      textInput(field).value = '';
      selectChoice(field, heard.value);
    } else {
      textInput(field).value = field === 'date' ? heard.raw.trim() : String(heard.value);
    }
    showError(field, '');
    stop?.();
    sheet.close();
    microphone.focus();
  });
  $('listen-type').addEventListener('click', () => {
    stop?.();
    sheet.close();
    if (choices.includes(field)) showTyping.open = true;
    textInput(field).focus();
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    trackStart();
    const input = {};
    let firstError;
    for (const key of ordered) {
      const raw = textInput(key).value.trim();
      const relevant = key !== 'month' || selected.pregnant === 'yes';
      const value = relevant && (raw ? visitFieldValue(key, raw) : selected[key]);
      const required = ['name', 'pregnant', 'date'].includes(key);
      const error = relevant && ((value === undefined && (required || raw)) || invalidMeasurement(key, value));
      showError(key, error ? messages[key] : '');
      if (error) firstError ??= key;
      else if (relevant) input[key] = value;
    }
    if (firstError) return focusField(firstError);
    let dateText = textInput('date').value.trim();
    if (dateText) dateText = `अगली मुलाकात ${dateText}`;
    const raw = [input.name, input.pregnant === 'yes' ? 'गर्भवती' : 'गर्भवती नहीं', input.month && `${input.month} महीने`, input.bp && `बीपी ${input.bp}`,
      input.iron && `आयरन गोली ${input.iron === 'yes' ? 'दी' : 'नहीं दी'}`, dateText].filter(Boolean).join(', ');
    openReview({
      name: input.name,
      category: input.pregnant === 'yes' ? 'गर्भवती' : 'अन्य',
      month: input.month,
      bp: input.bp,
      ironGiven: input.iron === undefined ? undefined : input.iron === 'yes',
      medicine: input.iron === 'yes' ? 'आयरन' : '',
      date: input.date,
      raw,
    }, firstInteraction);
  });

  return {
    reset() {
      form.reset();
      for (const key of choices) selectChoice(key, undefined);
      for (const key of ordered) showError(key, '');
      showTyping.open = false;
      firstInteraction = undefined;
    },
  };
}
