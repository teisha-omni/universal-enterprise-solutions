"""Run from repository root with Playwright and system Chromium. All requests intercepted."""
from pathlib import Path
from playwright.sync_api import sync_playwright

import json
import subprocess

# Use real Worker headers with intercepted HTML and no live tracking.
headers = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', """
import worker from './src/index.js';
const env = {ENVIRONMENT: 'production', ASSETS: {fetch: () => new Response(null)}};
const results = {};
for (const path of ['/', '/privacy', '/sitemap', '/analytics-frame']) {
  const r = await worker.fetch(new Request('https://universalenterprisesolutions.com'+path), env);
  results[path] = Object.fromEntries(r.headers);
}
console.log(JSON.stringify(results));
"""]))
site = 'https://universalenterprisesolutions.com'
assets = Path('public')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_context(viewport={'width': 360, 'height': 720}).new_page()
    def route(req):
        path = req.request.url
        if path in (site + '/preferences.js', site + '/analytics.js'):
            req.fulfill(path=assets / path.split('/')[-1], content_type='text/javascript')
        elif path == site + '/analytics-frame':
            req.fulfill(headers=headers['/analytics-frame'], path=assets / 'analytics-frame.html', content_type='text/html')
        elif path in (site+'/', site+'/privacy', site+'/sitemap'):
            req.fulfill(headers=headers[path[len(site):]], path=assets / ((path[len(site)+1:] or 'index') + '.html'), content_type='text/html')
        else:
            req.abort()
    page.route('**/*', route)
    # Simulate the rollback switch only for the disabled-panel tests.
    page.route(site + '/preferences.js', lambda r: r.fulfill(
        body=(assets / 'preferences.js').read_text().replace('enableGA4 = true', 'enableGA4 = false'),
        content_type='text/javascript'))
    for path in ('/', '/sitemap', '/privacy'):
        page.goto(site+path)
        if path == "/privacy":
            address = "privacy@universalenterprisesolutions.com"
            link = page.locator("main a[href^=mailto]")
            notice = page.locator("main").inner_text()
            assert "two months" in notice and "90 days" in notice
            assert "does not restart" in notice and "aggregated data" in notice
            assert link.inner_text(timeout=3000) == address
            assert link.get_attribute("href") == "mailto:" + address
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.locator('#ues-manage').click(timeout=3000)
        assert page.locator('#ues-options').is_visible()
        assert not page.get_by_text('Accept', exact=True).is_visible()
        page.keyboard.press('Escape')
        assert not page.locator('#ues-options').is_visible()
    page.set_default_timeout(3500)
    page.goto(site + "/")
    def simulate():
        page.evaluate("""async () => {
          document.querySelector('#ues-manage').parentElement.remove();
          window.events = [];
          (await import('/preferences.js')).preferences({
            start:()=>events.push('start'), stop:()=>events.push('stop')
          });
        }""")
    simulate()
    for width, height in [(320, 568), (390, 844), (1440, 900), (360, 720)]:
        page.set_viewport_size(dict(width=width, height=height))
        assert page.locator('#ues-options').evaluate('el => el.scrollWidth <= el.clientWidth')
        assert page.locator('#ues-title').evaluate('el => parseFloat(getComputedStyle(el).fontSize) <= 32')
        buttons = page.locator('#ues-options div button').all()
        a, b = [button.bounding_box() for button in buttons]
        assert abs(a['width'] - b['width']) < 1 and a['height'] == b['height'] >= 44
    assert page.evaluate('events') == []
    page.get_by_text('Reject', exact=True).click()
    assert page.evaluate('events') == []
    page.reload()
    simulate()
    assert not page.locator('dialog').is_visible()
    page.locator('#ues-manage').click()
    page.get_by_text('Accept', exact=True).click()
    assert page.evaluate('events') == ['start']
    page.locator('#ues-manage').click()
    page.get_by_text('Reject', exact=True).click()
    assert page.evaluate('events') == ['start','stop']
    page.reload()
    page.evaluate("() => { Storage.prototype.setItem = () => {throw Error()} }")
    simulate()
    page.locator('#ues-manage').click()
    page.get_by_text('Accept', exact=True).click()
    assert page.evaluate('events') == []
    # Exercise the real adapter with the external script intercepted.
    requests = []
    page.on('request', lambda req: requests.append(req.url) if 'googletagmanager' in req.url else None)
    page.goto(site+'/')
    page.evaluate("""async () => {
        localStorage.clear();
        document.querySelector('#ues-manage').parentElement.remove();
        history.replaceState(null, '', '/?token=secret#private');
        const { analytics } = await import('/analytics.js');
        (await import('/preferences.js')).preferences(analytics);
    }""")
    page.get_by_text('Reject', exact=True).click()
    page.evaluate("dispatchEvent(new Event('ues:lead'))")
    assert not requests and page.evaluate('!window.uesAnalyticsLayer')
    page.locator('#ues-manage').click()
    with page.expect_request('https://www.googletagmanager.com/gtag/js?id=G-RTGNHTWQ26&l=uesAnalyticsLayer', timeout=4000):
        page.get_by_text('Accept', exact=True).click()
    page.evaluate("""() => {
        dispatchEvent(new Event('ues:lead'));
        dispatchEvent(new Event('ues:subscription-request'));
        const a = document.querySelector('a[href="capability-statement.pdf"]');
        a.onclick = e => e.preventDefault();
        a.click();
        document.cookie = '_ga=test; Path=/';
    }""")
    def events():
        return page.evaluate("uesAnalyticsLayer.filter(x=>x[0]==='event').map(x=>x[1])")
    expected = ['page_view','generate_lead','subscription_request','capability_download_click']
    assert events() == expected and len(requests) == 1
    assert page.evaluate("!JSON.stringify(uesAnalyticsLayer).match(/secret|private/)")
    page.locator('#ues-manage').click()
    page.get_by_text('Reject', exact=True).click()
    page.evaluate("dispatchEvent(new Event('ues:lead'))")
    assert page.evaluate("!window.uesAnalyticsLayer && !document.cookie.includes('_ga=')")
    # Exercise the candidate initialization with the release switch on, offline only.
    page.unroute(site + '/preferences.js')
    page.evaluate('localStorage.clear()')
    requests.clear()
    page.goto(site + '/')
    assert page.locator('#ues-options').is_visible() and not requests
    page.keyboard.press('Escape')
    assert not requests
    page.locator('#ues-manage').click()
    page.get_by_text('Reject', exact=True).click()
    page.reload()
    assert not requests and not page.locator('#ues-options').is_visible()
    page.locator('#ues-manage').click()
    with page.expect_request('**/gtag/js?*', timeout=4000):
        page.get_by_text('Accept', exact=True).click()
    assert events() == ['page_view']
    page.reload()
    page.wait_for_selector('iframe[src="/analytics-frame"]', state='attached')
    page.wait_for_load_state('load')
    assert events() == ['page_view'] and len(requests) == 2
    # Verify cross-tab withdrawal and deny by default on transaction URLs.
    other = page.context.new_page()
    other.set_default_timeout(4000)
    other.route('**/*', route)
    other.route(site + '/newsletter/**', lambda r: r.fulfill(
        body='<script type="module" src="/preferences.js"></script>', content_type='text/html'))
    for action in ('confirm', 'unsubscribe'):
        other.goto(site + '/newsletter/' + action + '?token=synthetic')
        assert other.locator('#ues-manage').count() == 1
        assert other.evaluate('!window.uesAnalyticsLayer')
    other.goto(site + '/sitemap')
    assert other.evaluate('window.uesAnalyticsLayer.length > 0')
    other.evaluate("document.cookie = '_ga_RTGNHTWQ26=test; Path=/'")
    page.locator('#ues-manage').click()
    page.get_by_text('Reject', exact=True).click()
    page.reload()
    assert len(requests) == 2 and page.evaluate('!window.uesAnalyticsLayer')
    other.wait_for_function("window['ga-disable-G-RTGNHTWQ26'] === true")
    assert other.evaluate("!document.cookie.includes('_ga_')")
    assert other.evaluate("""() => {
        dispatchEvent(new Event('ues:lead'));
        return !window.uesAnalyticsLayer && !document.querySelector('iframe[src="/analytics-frame"]');
    }""")
    browser.close()
    print('Offline privacy controls passed')
