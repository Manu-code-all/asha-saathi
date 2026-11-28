import assert from 'node:assert/strict';
import test from 'node:test';
import { dueThisWeek, parseVisit, visitDate, visitMeasurements } from './visits.mjs';

const now = new Date(2026, 10, 29);

test('newborn weights preserve fractional kilos and grams', () => {
  for (const [phrase, weight] of [
    ['साढ़े तीन किलो', 3.5], ['तीन किलो दो सौ ग्राम', 3.2], ['3 किलो 500 ग्राम', 3.5],
    ['तीन दशमलव पाँच किलो', 3.5], ['ढाई किलो, 2500 ग्राम', 2.5], ['2500 ग्राम', 2.5], ['डेढ़ किलो', 1.5],
  ]) assert.equal(visitMeasurements(phrase).weight, weight, phrase);
});

test('age and follow-up offsets stay out of pregnancy month', () => {
  assert.equal(parseVisit('राधा देवी का बच्चा दस महीने का', now).month, undefined);
  const visit = parseVisit('Sunita Devi गर्भवती अगली मुलाकात एक महीने बाद', now);
  assert.equal(visit.name, 'Sunita Devi');
  assert.equal(visit.month, undefined);
  assert.equal(visit.date, '2026-12-29');
  for (const phrase of ['सातवें महीने', '7वां महीना', 'महीना सात']) {
    assert.equal(visitMeasurements(phrase, 'गर्भवती').month, 7);
  }
  assert.equal(visitDate('कल या परसों', now), '');
  assert.equal(visitDate('15 दिन में', now), '2026-12-14');
  assert.equal(visitDate('दिसंबर 5', now), '2026-12-05');
  assert.equal(visitDate('एक महीने बाद', new Date(2026, 0, 31)), '2026-02-28');
});

test('treatment negation is local and BP accepts common variants', () => {
  const visit = parseVisit('राधा देवी जी गर्भवती बीपी 120 से 80 आयरन दी, कैल्शियम नहीं दी, टीटी और टीका लगा', now);
  assert.equal(visit.name, 'राधा देवी');
  assert.equal(visit.bp, '120/80');
  assert.equal(visit.medicine, 'आयरन, टीटी, टीका');
  assert.equal(visitMeasurements('बीपी हाई').bp, 'हाई');
  assert.equal(parseVisit('बीपी सामान्य गर्भवती').name, '');
});

test('overdue visits remain visible until done', () => {
  const visits = [{date:'2026-11-27'}, {date:'2026-11-28', done:true}, {date:'2026-11-29'}, {date:'2026-12-03'}];
  const { overdue, due, next } = dueThisWeek(visits, now);
  assert.deepEqual(overdue, [visits[0]]);
  assert.deepEqual(due, [visits[2]]);
  assert.equal(next, visits[3]);
});
