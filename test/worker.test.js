import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../src/index.js';

const config = JSON.parse(readFileSync('wrangler.jsonc'));
const site = 'https://universalenterprisesolutions.com';
const prod = config.env.production.vars;
const assets = {
  fetch(request) {
    const path = new URL(request.url).pathname;
    const file = /^\/(es|fr|de|pt|zh|ja|ar)\/$/.test(path) ? path.slice(1) + "index.html" : {'/':'index.html','/sitemap':'sitemap.html','/privacy':'privacy.html',
      '/capability-statement.pdf':'capability-statement.pdf',
      '/sitemap.xml':'sitemap.xml','/robots.txt':'robots.txt'}[path];
    return file ? new Response(readFileSync('public/' + file)) : new Response(null, { status: 404 });
  }
};
function get(path, vars = prod, origin = site, method = 'GET') {
  return worker.fetch(new Request(origin + path, { method }), { ...vars, ASSETS: assets });
}

test('local and staging cannot use the production database', () => {
  const targets = [config, config.env.staging, config.env.production];
  assert.equal(new Set(targets.map(t => t.name)).size, 3);
  const [binding] = config.env.production.d1_databases;
  assert.equal(binding.binding, 'DB');
  for (const target of targets.slice(0,2)) {
    assert.equal(target.vars.CAPTURE_ENABLED, 'false');
    assert.ok(target.d1_databases.every(db => db.database_id !== binding.database_id));
  }
  assert.equal(config.assets.run_worker_first, true);
  assert.equal(config.assets.html_handling, 'auto-trailing-slash');
});

test('canonical production robots advertises only a crawlable sitemap', async () => {
  const robots = await (await get('/robots.txt')).text();
  assert.match(robots, /Allow: \/\n/);
  assert.ok(robots.includes('Sitemap: ' + site + '/sitemap.xml'));
  assert.equal((await get('/robots.txt', prod, site, 'HEAD')).body, null);
  const xml = await (await get('/sitemap.xml')).text();
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  assert.deepEqual(urls, [site + '/', site + '/sitemap', site + '/capability-statement.pdf', ...['/es/', '/fr/', '/de/', '/pt/', '/zh/', '/ja/', '/ar/', '/insights/'].map(path => site + path)]);
  for (const url of urls) {
    const res = await get(new URL(url).pathname);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('X-Robots-Tag'), null);
    if (url.endsWith('.pdf')) {
      assert.equal((await res.text()).slice(0,5), '%PDF-');
      continue;
    }
    assert.ok((await res.text()).includes('href="' + url + '"'));
  }
});

test('unknown environments, staging and preview hosts fail closed', async () => {
  for (const [vars, host] of [[{},site],[config.vars,site],[config.env.staging.vars,site],
    [prod,'https://preview.example']]) {
    assert.match(await (await get('/robots.txt',vars,host)).text(), /Disallow: \//);
    assert.equal((await get('/capability-statement.pdf',vars,host)).headers.get('X-Robots-Tag'),'noindex, nofollow');
    assert.equal((await get('/',vars,host)).headers.get('X-Robots-Tag'),'noindex, nofollow');
    for (const path of ['/api/capture','/newsletter/confirm','/newsletter/unsubscribe']) {
      const res = await get(path,{...vars,CAPTURE_ENABLED:'true'},host,'POST');
      assert.equal(res.status,503);
    }
  }
});

test('errors, privacy and transactional pages remain excluded', async () => {
  for (const path of ['/privacy','/missing','/api/capture','/newsletter/confirm','/newsletter/unsubscribe']) {
    const res = await get(path);
    assert.equal(res.headers.get('X-Robots-Tag'),'noindex, nofollow');
    assert.equal(res.headers.get('X-Content-Type-Options'),'nosniff');
  }
  assert.equal((await get('/api/capture')).status,405);
  assert.equal((await get('/api/capture',prod,site,'POST')).status,403);
});

test('public aliases redirect to canonical HTTPS without losing attribution', async () => {
  for (const origin of [site.replace('https:', 'http:'), site.replace('://', '://www.'), site]) {
    const res = await get('/index.html?utm_source=review', prod, origin);
    assert.equal(res.status, 308);
    assert.equal(res.headers.get('Location'), site + '/?utm_source=review');
    assert.equal((await get('/sitemap.html', prod, origin, 'HEAD')).headers.get('Location'), site + '/sitemap');
    for (const [path, method] of [['/api/capture','POST'], ['/newsletter/confirm','GET'], ['/newsletter/unsubscribe','POST']]) {
      assert.equal((await get(path, prod, origin, method)).headers.get('Location'), null);
    }
  }
  assert.equal((await get('/', prod, site.replace('https:', 'http:'))).headers.get('Location'), site + '/');
});

test('localized pages retain form values and reciprocal language links, with previews excluded', async () => {
  const english = await (await get('/')).text();
  const options = [...english.matchAll(/<option>([^<]+)</g)].map(m => m[1]);
  const languages = ['en', 'es', 'fr', 'de', 'pt', 'zh', 'ja', 'ar'];
  for (const code of languages) {
    const path = code === 'en' ? '/' : '/' + code + '/';
    const html = await (await get(path)).text();
    assert.ok(html.includes('href="' + site + path + '" rel="canonical"'));
    for (const other of languages) {
      const tag = other === 'zh' ? 'zh-Hans' : other;
      const target = other === 'en' ? '/' : '/' + other + '/';
      assert.ok(html.includes('hreflang="' + tag + '" href="' + site + target + '"'));
    }
    if (code !== 'en') {
      assert.deepEqual([...html.matchAll(/<option value="([^"]+)"/g)].map(m => m[1]), options);
    }
    const preview = await get(path, config.vars, 'https://preview.example');
    assert.equal(preview.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  }
});

test('production HTTPS protections cover language pages, private routes and errors', async () => {
  for (const path of ['/', '/es/', '/de/', '/fr/', '/zh/', '/pt/', '/ja/', '/ar/', '/privacy',
                      '/sitemap', '/api/capture', '/index.html', '/absent']) {
    const { headers } = await get(path);
    assert.equal(headers.get('Strict-Transport-Security'), 'max-age=2592000');
    assert.equal(headers.get('X-Frame-Options'), 'DENY');
    assert.match(headers.get('Permissions-Policy'), /camera=\(\)/);
    for (const directive of ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'none'",
                             "form-action 'self'", "script-src-attr 'none'"]) {
      assert.ok(headers.get('Content-Security-Policy').includes(directive));
    }
  }
  for (const host of ['http://universalenterprisesolutions.com', 'https://preview.example']) {
    assert.equal((await get('/', prod, host)).headers.has('Strict-Transport-Security'), false);
  }
  const { headers } = await get('/newsletter/confirm');
  assert.match(headers.get('Content-Security-Policy'), /default-src 'none'/);
  assert.equal(headers.get('Referrer-Policy'), 'strict-origin');
  const frame = await get('/analytics-frame');
  assert.match(frame.headers.get('Content-Security-Policy'), /frame-ancestors 'self'/);
  assert.equal(frame.headers.get('X-Frame-Options'), 'SAMEORIGIN');
});

test('400 capture diagnostics omit submitted details', async t => {
  const { onRequestPost } = await import('../src/capture.js');
  const log = t.mock.method(console, 'info', () => {});
  for (const [body, reason] of [['{','json_invalid'], ['[]','object_required'],
    ['{"email":"private@example.org"}','invalid_fields'],
    ['{"kind":"subscriber","consent":"yes","email":"private@example.org"}','token_missing_or_invalid']]) {
    const request = new Request(site + '/api/capture', {method:'POST',body,
      headers:{Origin:site,'Content-Type':'application/json'}});
    const response = await onRequestPost({request,env:{DB:{},TURNSTILE_SECRET_KEY:'test'}});
    assert.equal(response.status,400);
    assert.deepEqual(log.mock.calls.at(-1).arguments,['ues-capture validation',reason]);
  }
});
