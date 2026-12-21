import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../src/index.js';

test('Worker previews omit D1 and disable capture and scheduled mail', async t => {
  const { previews } = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'));
  assert.deepEqual(previews.d1_databases, []);
  assert.deepEqual(previews.vars, { ENVIRONMENT: 'preview', CAPTURE_ENABLED: 'false' });
  const network = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected network request'));
  const request = new Request('https://preview.workers.dev/api/capture', { method: 'POST' });
  assert.equal((await worker.fetch(request, previews.vars)).status, 503);
  await worker.scheduled({ scheduledTime: Date.UTC(2026, 0, 1, 16) }, previews.vars);
  assert.equal(network.mock.callCount(), 0);
});
