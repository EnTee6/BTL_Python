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

test('replace rejects repeated player-club keys while merge keeps consecutive updates', () => {
  const preview = parseUploadedDataset('duplicate.csv', [
    'name,team,goals',
    'Mohamed Salah,Liverpool,29',
    'Mohamed Salah,Other,2',
    'mohamed salah,liverpool,30',
  ].join('\n'));
  assert.match(preview.replaceError ?? '', /mohamed salah.*liverpool/i);
  assert.throws(() => applyDatasetImport([], preview.records, 'replace'), /mohamed salah.*liverpool/i);
  assert.equal(preview.error, undefined);
  const [updated, other] = applyDatasetImport([], preview.records, 'merge');
  assert.equal(updated.standard_goals, 30);
  assert.equal(other.club, 'Other');
  assert.equal(parseUploadedDataset('clubs.csv', [
    'name,team', 'Mohamed Salah,Liverpool', 'Mohamed Salah,Other',
  ].join('\n')).replaceError, undefined);
});

const rateFixture = normalizePlayerRecord({
  name: 'Mohamed Salah', club: 'Liverpool', minutes: 2700, goals: 29, assists: 18, penalties: 9,
  goals_no_penalty: 20, standard_goals_per90: 0.97, standard_assists_per90: 0.6,
  standard_goals_assists_per90: 1.57, standard_goals_pens_per90: 0.67,
  standard_goals_assists_pens_per90: 1.27, standard_minutes_90s: 30,
  shots: 90, shots_on_target: 45, shooting_shots_per90: 3, shooting_shots_on_target_per90: 1.5,
  standard_xg: 22, standard_xg_assist: 14, standard_npxg: 15, standard_npxg_xg_assist: 29,
  playing_time_minutes: 2700, playing_time_plus_minus: 30, playing_time_plus_minus_per90: 1,
});

test('merge computes goal and assist rates without changing unrelated rates', () => {
  const key = { player_name: 'Mohamed Salah', club: 'Liverpool' };
  const goalRows = parseUploadedDataset('goals.csv', 'player,team,goals\nMohamed Salah,Liverpool,30').records;
  const [updatedGoals] = applyDatasetImport([rateFixture], goalRows, 'merge');
  assert.equal(updatedGoals.standard_goals_per90, 1);
  assert.equal(updatedGoals.standard_goals_assists_per90, 1.6);
  assert.equal(updatedGoals.standard_goals_pens, 21);
  assert.equal(updatedGoals.standard_goals_pens_per90, 0.7);
  assert.equal(updatedGoals.standard_goals_assists_pens_per90, 1.3);
  assert.equal(updatedGoals.standard_assists_per90, rateFixture.standard_assists_per90);
  assert.equal(updatedGoals.shooting_shots_per90, rateFixture.shooting_shots_per90);

  const [updatedAssists] = applyDatasetImport([updatedGoals], [{ ...key, assists: 0 }], 'merge');
  assert.equal(updatedAssists.standard_assists_per90, 0);
  assert.equal(updatedAssists.standard_goals_assists_per90, 1);
  assert.equal(updatedAssists.standard_goals_assists_pens_per90, 0.7);
  assert.equal(updatedAssists.standard_goals_pens_per90, 0.7);
});

test('merge recalculates rates that use standard minutes and respects separate minutes', () => {
  const rows = parseUploadedDataset(
    'minutes.csv',
    'name,team,minutes_played,standard_minutes_90s,standard_goals_per90\nMohamed Salah,Liverpool,900,30,0.97',
  ).records;
  const [edited] = applyDatasetImport([rateFixture], rows, 'merge');
  assert.equal(edited.standard_minutes_90s, 10);
  assert.equal(edited.standard_goals_per90, 2.9);
  assert.equal(edited.standard_assists_per90, 1.8);
  assert.equal(edited.standard_goals_assists_per90, 4.7);
  assert.equal(edited.standard_goals_pens_per90, 2);
  assert.equal(edited.standard_goals_assists_pens_per90, 3.8);
  assert.equal(edited.shooting_shots_per90, 9);
  assert.equal(edited.shooting_shots_on_target_per90, 4.5);
  assert.equal(edited.standard_xg_per90, 2.2);
  assert.equal(edited.standard_xg_xg_assist_per90, 3.6);
  assert.equal(edited.standard_npxg_xg_assist_per90, 2.9);
  assert.equal(edited.playing_time_plus_minus_per90, 1);

  const [timeEdited] = applyDatasetImport([edited], [{
    name: 'Mohamed Salah', team: 'Liverpool', playing_time_minutes: 900,
  }], 'merge');
  assert.equal(timeEdited.playing_time_plus_minus_per90, 3);
});

test('merge uses the supplied goals and assists total to refresh the corresponding rate', () => {
  const csv = [
    'name,team,goals,goals_assists,goals_no_penalty,standard_goals_per90,standard_goals_assists_per90,standard_goals_pens_per90',
    'Mohamed Salah,Liverpool,30,49,20,0.97,1.57,0.67',
  ].join('\n');
  const [edited] = applyDatasetImport([rateFixture], parseUploadedDataset('full.csv', csv).records, 'merge');
  assert.equal(edited.standard_goals_assists, 49);
  assert.equal(edited.standard_goals_pens, 21);
  assert.equal(edited.standard_goals_per90, 1);
  assert.equal(edited.standard_goals_assists_per90, 1.63);
  assert.equal(edited.standard_goals_pens_per90, 0.7);
});

test('merge distinguishes an explicit missing goal contribution total from a blank cell', () => {
  const header = 'name,team,goals,goals_assists';
  const row = 'Mohamed Salah,Liverpool,30,';
  const [cleared] = applyDatasetImport(
    [rateFixture], parseUploadedDataset('clear.csv', `${header}\n${row}N/a`).records, 'merge',
  );
  assert.equal(cleared.standard_goals_assists, null);
  assert.equal(cleared.standard_goals_assists_per90, null);
  assert.equal(normalizePlayerRecord(cleared).standard_goals_assists, null);

  const [recalculated] = applyDatasetImport(
    [rateFixture], parseUploadedDataset('blank.csv', `${header}\n${row}`).records, 'merge',
  );
  assert.equal(recalculated.standard_goals_assists, 48);
  assert.equal(recalculated.standard_goals_assists_per90, 1.6);
});

test('merge preserves blank cells and standalone rates, and clears rates with missing inputs', () => {
  const key = { name: 'Mohamed Salah', team: 'Liverpool' };
  const [blank] = applyDatasetImport([rateFixture], [{ ...key, goals: ' ', minutes: '' }], 'merge');
  assert.deepEqual(blank, rateFixture);
  const [supplied] = applyDatasetImport([rateFixture], [{ ...key, standard_goals_per90: 1.01 }], 'merge');
  assert.equal(supplied.standard_goals_per90, 1.01);
  assert.equal(supplied.standard_goals_assists_per90, rateFixture.standard_goals_assists_per90);

  for (const minutes of [0, null]) {
    const [unavailable] = applyDatasetImport([rateFixture], [{ ...key, minutes }], 'merge');
    assert.equal(unavailable.standard_goals_per90, null);
    assert.equal(unavailable.standard_assists_per90, null);
    assert.equal(unavailable.shooting_shots_per90, null);
  }
  const [cleared] = applyDatasetImport([rateFixture], [{ ...key, goals: 'N/a' }], 'merge');
  assert.equal(cleared.standard_goals_per90, null);
  assert.equal(cleared.standard_goals_assists_per90, null);
  assert.equal(cleared.standard_goals_assists_pens_per90, null);
  assert.equal(cleared.standard_assists_per90, 0.6);
});
