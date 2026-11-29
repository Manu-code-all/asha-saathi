import assert from 'node:assert/strict';
import test from 'node:test';

test('draft transitions isolate patients and support discard, correction and confirmation', async () => {
  const nodes = new Map();
  function element() {
    return {
      addEventListener(name, handler) { this[name] = handler; },
      replaceChildren(...children) { this.children = children; },
      setAttribute() {}, append() {}, prepend() {}, focus() {},
    };
  }
  function get(id) {
    if (!nodes.has(id)) nodes.set(id, {...element(), hidden: true});
    return nodes.get(id);
  }
  const utterances = [];
  let recognition;
  class Recognition {
    constructor() { recognition = this; }
    start() { this.onstart(); }
    result(transcript, confidence) {
      this.onresult({resultIndex:0, results:[{0:{transcript, confidence}, isFinal:true}]});
      this.onend();
    }
  }
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  globalThis.window = { SpeechRecognition: Recognition, speechSynthesis: {
    addEventListener() {}, getVoices: () => [], cancel() {}, speak: input => utterances.push(input),
  } };
  globalThis.document = { getElementById: get, createElement: element };
  let saved = [{ legacy: true }];
  globalThis.localStorage = { getItem: () => JSON.stringify(saved), setItem: (_, value) => { saved = JSON.parse(value); } };
  await import('./app.mjs');
  function type(value) {
    get('input').value = value;
    get('typed').submit({preventDefault() {}});
  }
  type('हेलो');
  type('मुझे मदद चाहिए');
  type('आज किसकी मुलाकात है');
  assert.equal(get('discard').hidden, true);
  type('सुनीता देवी बीपी सामान्य');
  type('यह गर्भवती है');
  type('कल बीपी सामान्य');
  assert.match(get('draft').textContent, /नाम — सुनीता देवी/);
  assert.equal(get('confirm').hidden, false);
  type('रीना देवी नवजात वजन साढ़े तीन किलो अगली मुलाकात इस हफ्ते शनिवार');
  assert.match(get('draft').textContent, /नाम — सुनीता देवी/);
  assert.equal(get('decision').hidden, false);
  type('हाँ');
  assert.match(get('draft').textContent, /रीना देवी/);
  assert.doesNotMatch(get('draft').textContent, /सुनीता/);
  type('नहीं');
  assert.equal(get('confirm').hidden, true);
  type('जी हाँ');
  assert.equal(get('confirm').hidden, false);
  assert.equal(saved.length, 1);
  type('रीना देवी की अगली मुलाकात कल');
  type('सेव करो');
  assert.equal(saved[0].name, 'रीना देवी');
  assert.equal(saved[0].weight, 3.5);
  assert.match(saved[0].recordedAt, /^\d{4}-\d{2}-\d{2}T/);
  assert(saved[0].entryDurationMs >= 0);
  assert.deepEqual(saved[1], {legacy:true});
  assert(utterances.some(utterance => utterance.lang === 'hi-IN' && utterance.text.includes('रीना')));
  assert.equal(get('voice-note').hidden, false);
  type('रीना देवी नवजात अगली मुलाकात कल');
  type('सही है');
  assert.equal(get('decision').hidden, false);
  type('बिल्कुल');
  assert.equal(saved[0].done, true);
  assert.equal(saved[1].name, 'रीना देवी');
  type('सुनीता देवी गर्भवती');
  type('रद्द करो');
  assert.equal(get('discard').hidden, true);
  type('सुनीता देवी गर्भवती');
  get('discard').click();
  assert.equal(get('discard').hidden, true);
  get('mic').click();
  recognition.result('सुनीता देवी गर्भवती अगली मुलाकात कल', 0.4);
  assert.equal(get('discard').hidden, true);
  get('mic').click();
  recognition.result('सुनीता देवी गर्भवती अगली मुलाकात कल', 0);
  assert.equal(get('confirm').hidden, false);
});
