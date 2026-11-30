import assert from 'node:assert/strict';
import test from 'node:test';
import { followUpDates, reminderCalendar } from './schedule.mjs';

test('approved offsets support month and year boundaries, Hindi digits and deduplication', () => {
  assert.deepEqual(followUpDates('2026-12-29', '०, ३, १४, ३'), ['2026-12-29', '2027-01-01', '2027-01-12']);
  assert.deepEqual(followUpDates('2028-03-01', '-1, 0', { allowBefore: true }), ['2028-02-29', '2028-03-01']);
  assert.deepEqual(followUpDates('2026-02-30', '3'), []);
  assert.deepEqual(followUpDates('2026-12-29', '-1, 3'), []);
  assert.deepEqual(followUpDates('2026-12-29', '3,,14'), []);
});

test('calendar emits one generic future reminder per date and no patient information', () => {
  const records = [{ date: '2031-01-03', name: 'Fictional patient', bp: '120/80' }, { date: '2031-01-04', done: true }];
  const tasks = [{ date: '2031-01-03', kind: 'newborn', name: 'Fictional patient' }, { date: '2031-01-05', kind: 'incentive' }, { date: '2030-12-08', kind: 'pregnancy' }];
  const result = reminderCalendar(records, tasks, '09:00', new Date('2031-01-01T12:00:00Z'));
  assert.equal(result.count, 1);
  assert.match(result.text, /BEGIN:VCALENDAR\r\n/);
  assert.match(result.text, /UID:asha-saathi-2031-01-03@asha-saathi.local\r\n/);
  assert.match(result.text, /BEGIN:VALARM\r\nTRIGGER:PT0M/);
  assert.doesNotMatch(result.text, /Fictional patient|120\/80/);
  assert.equal(reminderCalendar(records, tasks, '99:99').count, 0);
});
