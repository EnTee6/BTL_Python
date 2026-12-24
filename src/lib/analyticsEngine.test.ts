import assert from 'node:assert/strict';
import test from 'node:test';
import { requestAnalysis } from './analysisClient';

test('analysis sends the exact dataset and selected K to the API', async (t) => {
  const players = [{ id: 'id', player_name: 'Player', club: 'Club' }];
  const payload = { players, k: 3 };
  const signal = new AbortController().signal;
  const fetch = t.mock.method(globalThis, 'fetch', async (path: string, options: RequestInit) => {
    assert.equal(path, '/api/analysis/clustering');
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(String(options.body)), payload);
    assert.equal(options.signal, signal);
    return Response.json({ ready: true, activeK: 3 });
  });
  assert.deepEqual(await requestAnalysis('clustering', payload, signal), { ready: true, activeK: 3 });
  assert.equal(fetch.mock.callCount(), 1);
});

test('analysis surfaces the API error or falls back to a readable message', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch');
  fetch.mock.mockImplementationOnce(async () => Response.json({ error: 'Dịch vụ chưa sẵn sàng.' }, { status: 502 }));
  fetch.mock.mockImplementationOnce(async () => new Response('<html>', { status: 500 }), 1);
  await assert.rejects(requestAnalysis('valuation', { players: [] }), /Dịch vụ chưa sẵn sàng/);
  await assert.rejects(requestAnalysis('valuation', { players: [] }), /Không tải được kết quả/);
});
