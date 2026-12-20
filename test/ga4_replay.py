"""Run from repo root with a local gtag/js snapshot for the configured ID and layer.
Usage: python test/ga4_replay.py /path/to/tag.js
No network fallback. Never commit the downloaded script.
"""
import sys
import time
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit
from playwright.sync_api import sync_playwright

site = 'https://universalenterprisesolutions.com'
tag = 'https://www.googletagmanager.com/gtag/js?id=G-RTGNHTWQ26&l=uesAnalyticsLayer'
snapshot = Path(sys.argv[1]).read_bytes()
assets = {'/': 'index.html', '/sitemap': 'sitemap.html',
          '/analytics-frame': 'analytics-frame.html',
          '/preferences.js': 'preferences.js', '/analytics.js': 'analytics.js'}
traffic = []
events = []


def intercept(route):
    req = route.request
    url = urlsplit(req.url)
    if url.netloc == site[8:] and url.path in assets:
        file = Path('public') / assets[url.path]
        body = file.read_text().replace('enableGA4 = false', 'enableGA4 = true')
        mime = 'text/javascript' if file.suffix == '.js' else 'text/html'
        return route.fulfill(body=body, content_type=mime)
    if req.url == tag:
        traffic.append('script')
        assert not req.headers.get('referer')
        return route.fulfill(body=snapshot, content_type='text/javascript')
    if url.netloc in (site[8:], 'challenges.cloudflare.com'):
        return route.abort()
    traffic.append(url.netloc)
    assert url.netloc == 'www.google-analytics.com' and url.path == '/g/collect', traffic
    payload = req.post_data or ''
    assert 'canary' not in unquote(req.url + payload + str(req.headers)).lower()
    for line in payload.splitlines() or ['']:
        params = parse_qs(url.query + '&' + line)
        assert params['tid'] == ['G-RTGNHTWQ26']
        assert params['dl'] in ([site + '/'], [site + '/sitemap'])
        assert params.get('dr', []) in ([], ['https://example.org'])
        events.append(params['en'][0])
    route.fulfill(status=204)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium',
                                 proxy={'server': 'http://127.0.0.1:1'},
                                 args=['--disable-quic', '--disable-background-networking'])
    context = browser.new_context(service_workers='block')
    context.route('**/*', intercept)
    page = context.new_page()
    page.goto(site + '/?token=canary#canary', referer='https://example.org/canary?q=canary')
    assert not traffic and not context.cookies()
    page.get_by_text('Reject', exact=True).click()
    page.evaluate("dispatchEvent(new Event('ues:lead'))")
    assert not traffic and not context.cookies()
    page.locator('#ues-manage').click()
    page.get_by_text('Accept', exact=True).click()
    page.evaluate("""() => {
        document.querySelector('input[type=email]').value = 'canary@example.invalid';
        dispatchEvent(new Event('ues:lead'));
        dispatchEvent(new Event('ues:subscription-request'));
        const a = document.querySelector('a[href="capability-statement.pdf"]');
        a.onclick = e => e.preventDefault();
        a.click();
    }""")
    page.wait_for_timeout(6500)  # Allow the tag's batch timer to fire.
    assert events == ['page_view', 'generate_lead', 'subscription_request',
                      'capability_download_click'], events
    cookies = context.cookies()
    assert sorted(c['name'] for c in cookies) == ['_ga', '_ga_RTGNHTWQ26']
    assert all(7775900 < c['expires'] - time.time() <= 7776000 for c in cookies)
    other = context.new_page()
    with other.expect_request(tag):
        other.goto(site + '/sitemap?key=canary')
    other.wait_for_function("""() => document.querySelector('iframe[src="/analytics-frame"]').contentWindow.google_tag_manager""")
    assert traffic.count('script') == 2
    other.evaluate("dispatchEvent(new Event('ues:lead'))")
    page.locator('#ues-manage').click()
    page.get_by_text('Reject', exact=True).click()
    other.wait_for_function("window['ga-disable-G-RTGNHTWQ26'] === true")
    count = len(traffic)
    for tab in (page, other):
        assert not tab.locator('iframe[src="/analytics-frame"]').count()
        tab.evaluate("dispatchEvent(new Event('ues:lead'))")
    page.wait_for_timeout(6500)
    page.reload()
    assert len(traffic) == count and not context.cookies(), traffic
    browser.close()
    print('Isolated Google tag replay passed')
