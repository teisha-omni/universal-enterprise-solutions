import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const script = readFileSync(new URL('../public/capture.js', import.meta.url), 'utf8');

test('both forms default to disabled, same-origin POST when scripts fail', () => {
  const forms = html.match(/<form\b[^>]*>[\s\S]*?<\/form>/gi);
  assert.equal(forms.length, 2);
  for (const form of forms) {
    const tag = form.slice(0, form.indexOf('>'));
    assert.match(tag, /method="post"/i);
    assert.match(tag, /action="\/api\/capture"/);
    assert.doesNotMatch(form, /formmethod|formaction/i);
    assert.match(form, /<button[^>]*type="submit"[^>]*\bdisabled\b/);
    assert.match(form, /data-form-fallback>[^<]+<a href="tel:[^"]+">.*<a href="mailto:/);
  }
});

for (const kind of ['lead', 'subscriber']) {
  test(`${kind} cancels native navigation and only submits after verification`, async () => {
    const fallback = {}, status = {}, requests = [];
    let submit;
    const button = {
      before() {},
      set disabled(value) {
        if (!value) assert.equal(typeof submit, 'function');
      },
    };
    const form = {
      dataset: { kind },
      querySelector(selector) {
        if (selector === '[data-form-fallback]') return fallback;
        if (selector === '[role=status]') return status;
        return button;
      },
      addEventListener(event, handler) {
        assert.equal(event, 'submit');
        submit = handler;
      },
      reset() {},
    };
    const window = {};
    runInNewContext(script, {
      window, AbortSignal, URLSearchParams, location: { search: '' },
      document: {
        querySelector: () => null, querySelectorAll: () => [form],
        createElement: () => ({ style: {} }), referrer: '',
      },
      FormData: class extends Map { constructor() { super(); } },
      fetch: async (url, options) => {
        requests.push({ url, ...options });
        return Response.json({ ok: true });
      },
    });
    assert.ok(!fallback.hidden);
    let prevented = 0;
    const event = { preventDefault() { prevented++; } };
    await submit(event);
    assert.equal(prevented, 1);
    assert.equal(requests.length, 0);

    window.turnstile = { render: () => 0, getResponse: () => 'synthetic', reset() {} };
    assert.match(status.textContent, /contact links/);
    window.initializeTurnstile();
    window.turnstile.getResponse = () => { throw new Error('widget unavailable'); };
    await submit(event);
    assert.equal(requests.length, 0);
    assert.match(status.textContent, /call or email/);
    window.turnstile.getResponse = () => 'synthetic';
    await submit(event);
    assert.equal(prevented, 3);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, '/api/capture');
    assert.equal(requests[0].method, 'POST');
    assert.equal(JSON.parse(requests[0].body).kind, kind);
    assert.match(status.textContent, /received/);
  });
}
