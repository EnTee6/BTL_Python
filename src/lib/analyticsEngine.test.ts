import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizePlayerRecord } from './datasetParser';
import { runValuationAnalysis } from './analyticsEngine';

function player(index: number, club = 'Club A') {
  return normalizePlayerRecord({
    player_name: `Player ${index}`,
    club,
    age: 20 + index,
    standard_minutes: 300 + 50 * index,
    standard_goals_per90: index / 30,
    etv_numeric: (index + 1) * 2e6,
  }, index);
}

test('valuation requires ten distinct labeled players', () => {
  const players = Array.from({ length: 9 }, (_, i) => player(i));
  assert.equal(runValuationAnalysis([...players, player(0, 'Club B')], []).mode, 'reference');
  const result = runValuationAnalysis([...players, player(9), player(0, 'Club B')], []);
  assert.equal(result.mode, 'trained');
  assert.equal(result.modelComparison.length, 3);
  assert.ok(result.modelComparison.every((metric) => Number.isFinite(metric.r2)));
});

test('reordering the dataset does not change which players are evaluated', () => {
  const players = [...Array.from({ length: 20 }, (_, i) => player(i)), player(3, 'Club B')];
  const initial = runValuationAnalysis(players, []).modelComparison;
  const reordered = runValuationAnalysis([...players].reverse(), []).modelComparison;
  assert.deepEqual(reordered, initial);
});
