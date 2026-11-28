import assert from 'node:assert/strict';
import test from 'node:test';

test('draft transitions isolate patients and support discard, correction and confirmation', async () => {
  const nodes = new Map();
  function element() {
    return {
      addEventListener(name, handler) { this[name] = handler; },
      replaceChildren(...children) { this.children = children; },
      setAttribute() {}, append() {}, focus() {},
    };
  }
  function get(id) {
    if (!nodes.has(id)) nodes.set(id, element());
    return nodes.get(id);
  }
  const utterances = [];
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  globalThis.window = { speechSynthesis: {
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
  type('सुनीता देवी गर्भवती');
  type('रीना देवी नवजात वजन साढ़े तीन किलो अगली मुलाकात इस हफ्ते शनिवार');
  assert.match(get('draft').textContent, /रीना देवी/);
  assert.doesNotMatch(get('draft').textContent, /सुनीता/);
  type('नहीं');
  assert.equal(get('confirm').hidden, true);
  type('हाँ');
  assert.equal(get('confirm').hidden, false);
  assert.equal(saved.length, 1);
  type('नहीं, कल');
  type('हाँ');
  assert.equal(saved[0].name, 'रीना देवी');
  assert.equal(saved[0].weight, 3.5);
  assert.match(saved[0].recordedAt, /^\d{4}-\d{2}-\d{2}T/);
  assert(saved[0].entryDurationMs >= 0);
  assert.deepEqual(saved[1], {legacy:true});
  assert(utterances.some(utterance => utterance.lang === 'hi-IN' && utterance.text.includes('रीना')));
  type('सुनीता देवी गर्भवती');
  type('रद्द करो');
  assert.equal(get('discard').hidden, true);
  type('सुनीता देवी गर्भवती');
  get('discard').click();
  assert.equal(get('discard').hidden, true);
});
