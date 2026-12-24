import assert from 'node:assert/strict';
import test from 'node:test';
import { applyDatasetImport, normalizePlayerRecord, parseUploadedDataset } from './datasetParser';

const original = normalizePlayerRecord({
  player_name: 'Mohamed Salah', club: 'Liverpool', position: 'FW', age: 32,
  nationality: 'EGY', goals: 29, assists: 18, goals_assists: 47,
  etv_numeric: 30200000, transfer_value: '€30,200,000',
  source_url: 'https://example.org/valuation', valuation_date: '2025-04-03',
});
const unchanged = normalizePlayerRecord({ name: 'Mohamed Salah', club: 'Other', goals: 2 });

test('merge a sparse CSV via the upload parser without propagating preview defaults', () => {
  const csv = 'player,team,goals,age\nMohamed Salah,Liverpool,30,';
  const preview = parseUploadedDataset('edit.csv', csv);
  assert.equal(preview.validCount, 1);
  const [patched, other] = applyDatasetImport([original, unchanged], preview.records, 'merge');
  assert.deepEqual(patched, { ...original, standard_goals: 30, standard_goals_assists: 48 });
  assert.equal(other, unchanged);
  assert.equal(original.standard_goals, 29);
  const [reported] = applyDatasetImport([original], [{ name: 'Mohamed Salah', team: 'Liverpool', goals: 30, assists: null, goals_assists: 48 }], 'merge');
  assert.equal(reported.standard_assists, null);
  assert.equal(reported.standard_goals_assists, 48);
});

test('apply consecutive partial updates per player and club, retain zero and insert new keys', () => {
  const rows = parseUploadedDataset('edit.json', JSON.stringify([
    { name: 'Mohamed Salah', team: 'Liverpool', assists: 0 },
    { name: 'Mohamed Salah', team: 'Liverpool', position: 'MF,FW' },
    { name: 'Mohamed Salah', team: 'New club', goals: 1 },
  ])).records;
  const [edited, other, added] = applyDatasetImport([original, unchanged], rows, 'merge');
  assert.equal(edited.standard_goals_assists, 29);
  assert.equal(edited.primary_position, 'MF');
  assert.equal(other, unchanged);
  assert.equal(added.club, 'New club');
  assert.equal(added.etv_numeric, null);
});

test('blank CSV cells preserve values; explicit missing input clears a field and its dependent values', () => {
  const cleared = applyDatasetImport([original], [{ name: 'Mohamed Salah', club: 'Liverpool', goals: 'N/a', age: null, etv: null }], 'merge')[0];
  assert.equal(cleared.age, null);
  assert.equal(cleared.standard_goals, null);
  assert.equal(cleared.standard_goals_assists, null);
  assert.equal(cleared.etv_numeric, null);
  assert.equal(cleared.transfer_value, null);
  assert.equal(cleared.valuation_date, null);
  assert.equal(cleared.source_url, null);
});

test('ETV and its display label are updated together without borrowing old provenance', () => {
  const key = { name: 'Mohamed Salah', club: 'Liverpool' };
  const [fromText] = applyDatasetImport([original], [{ ...key, market_value: '€42,000,000' }], 'merge');
  assert.equal(fromText.etv_numeric, 42000000);
  assert.equal(fromText.valuation_date, null);
  const [fromNumeric] = applyDatasetImport([original], [{ ...key, etv: 12300000, valuation_date: '2025-05-01' }], 'merge');
  assert.equal(fromNumeric.transfer_value, '€12.3M');
  assert.equal(fromNumeric.valuation_date, '2025-05-01');
});

test('replace normalizes only incoming rows, not the old dataset', () => {
  const rows = parseUploadedDataset('partial.csv', 'name,team,goals\nMohamed Salah,Liverpool,0').records;
  const [replaced, ...rest] = applyDatasetImport([original, unchanged], rows, 'replace');
  assert.equal(rest.length, 0);
  assert.equal(replaced.age, null);
  assert.equal(replaced.position, 'N/a');
  assert.equal(replaced.etv_numeric, null);
  assert.equal(replaced.standard_goals, 0);
});
