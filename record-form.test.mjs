import assert from 'node:assert/strict';
import test from 'node:test';
import { mountRecordForm } from './record-form.mjs';
import { invalidMeasurement, visitFieldValue } from './visits.mjs';

test('single answers reuse Hindi names, dates, categories and measurement parsing', () => {
  const now = new Date(2026, 10, 30);
  assert.equal(visitFieldValue('name', 'सुनीता देवी।'), 'सुनीता देवी');
  assert.equal(visitFieldValue('name', 'कल'), undefined);
  assert.equal(visitFieldValue('pregnant', 'जी हाँ'), 'yes');
  assert.equal(visitFieldValue('iron', 'नहीं।'), 'no');
  assert.equal(visitFieldValue('month', 'सात'), 7);
  assert.equal(visitFieldValue('month', 'सात महीने'), 7);
  assert(invalidMeasurement('month', visitFieldValue('month', '१५')));
  assert.equal(visitFieldValue('bp', 'ज़्यादा'), 'हाई');
  assert(invalidMeasurement('bp', visitFieldValue('bp', '299/80')));
  assert.equal(visitFieldValue('date', 'कल', now), '2026-12-01');
  assert.equal(visitFieldValue('date', '१५ तारीख', now), '2026-12-15');
  assert.equal(visitFieldValue('date', 'पंद्रह दिन बाद', now), '2026-12-15');
});

test('each mic applies just its own accepted answer and passes the draft to review', () => {
  const nodes = new Map();
  const listeners = {};
  const sections = {
    pregnant: ['yes', 'no'], bp: ['सामान्य', 'हाई', 'लो'], iron: ['yes', 'no'],
  };
  function node(id, dataset = {}) {
    return {
      id, dataset, value: '', hidden: false, attributes: {},
      addEventListener(type, action) { this[type] = action; },
      setAttribute(name, value) { this.attributes[name] = value; },
      removeAttribute(name) { delete this.attributes[name]; },
      showModal() { this.open = true; }, close() { this.open = false; }, focus() {}, reset() {},
    };
  }
  function get(id) {
    if (!nodes.has(id)) nodes.set(id, node(id));
    return nodes.get(id);
  }
  const chips = Object.entries(sections).flatMap(([choice, options]) => options.map(value => node(value, {choice, value})));
  const mics = ['name', 'pregnant', 'month', 'iron', 'date'].map(listen => node(listen, {listen}));
  get('visit-form').querySelectorAll = selector => {
    if (selector === '[data-choice]') return chips;
    if (selector === '[data-listen]') return mics;
    return chips.filter(chip => selector === `[data-choice="${chip.dataset.choice}"]`);
  };
  globalThis.document = { getElementById: get };
  globalThis.window = { addEventListener(type, action) { listeners[type] = action; } };
  let available = true;
  let callbacks;
  let review;
  const before = Date.now();
  mountRecordForm({
    canListen: () => available,
    listen(handlers) { callbacks = handlers; return () => {}; },
    openReview(visit, startedAt) { review = {visit, startedAt}; },
    messages: { name: 'नाम', pregnant: 'हाँ या नहीं', month: '1 से 9', date: 'तारीख' },
  });
  get('visit-date').value = 'कल';
  mics.find(mic => mic.id === 'name').click();
  callbacks.transcript('सुनीता');
  assert.equal(get('listening-transcript').textContent, 'सुनीता');
  assert.equal(get('visit-name').value, '');
  callbacks.answer('सुनीता देवी');
  assert.equal(get('visit-name').value, '');
  get('listen-accept').click();
  assert.equal(get('visit-name').value, 'सुनीता देवी');
  assert.equal(get('visit-date').value, 'कल');
  mics.find(mic => mic.id === 'pregnant').click();
  callbacks.answer('हाँ');
  get('listen-accept').click();
  assert.equal(get('visit-month-field').hidden, false);
  mics.find(mic => mic.id === 'month').click();
  callbacks.answer('पंद्रह');
  assert.equal(get('listen-accept').disabled, true);
  assert.equal(get('listening-status').textContent, '1 से 9');
  get('listen-again').click();
  callbacks.answer('सात');
  get('listen-accept').click();
  assert.equal(get('visit-month').value, '7');
  get('visit-text-bp').value = 'सामान्य';
  get('visit-text-bp').input();
  chips.find(chip => chip.dataset.choice === 'iron' && chip.dataset.value === 'no').click();
  available = false;
  listeners.offline();
  assert(mics.every(mic => mic.hidden));
  get('visit-form').submit({preventDefault() {}});
  assert.equal(review.visit.name, 'सुनीता देवी');
  assert.equal(review.visit.month, 7);
  assert.equal(review.visit.bp, 'सामान्य');
  assert.equal(review.visit.ironGiven, false);
  assert(review.startedAt >= before && review.startedAt <= Date.now());
});
