import assert from 'node:assert/strict';
import test from 'node:test';
import { visitCsv } from './care.mjs';

test('visit CSV omits names and raw notes and escapes text for spreadsheet readers', () => {
  const output = visitCsv([{ patientId: '=formula', name: 'Patient name', raw: 'Unstructured notes', category: 'नवजात', date: '2030-12-01', medicine: 'A, "B"' }]);
  assert.match(output, /^\uFEFF"patient_id"/u);
  assert(output.includes(`"'=formula"`));
  assert(output.includes('"A, ""B"""'));
  assert(!output.includes('Patient name'));
  assert(!output.includes('Unstructured notes'));
});
