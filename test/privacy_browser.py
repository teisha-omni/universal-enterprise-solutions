"""Run from repository root with Playwright and system Chromium. All requests intercepted."""
from pathlib import Path
from playwright.sync_api import sync_playwright

site = 'https://universalenterprisesolutions.com'
assets = Path('public')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page(viewport={'width': 360, 'height': 720})
    def route(req):
        path = req.request.url
        if path == site + '/preferences.js':
            req.fulfill(path=assets / 'preferences.js', content_type='text/javascript')
        elif path in (site+'/', site+'/privacy', site+'/sitemap'):
            req.fulfill(path=assets / ((path[len(site)+1:] or 'index') + '.html'), content_type='text/html')
        else:
            req.abort()
    page.route('**/*', route)
    for path in ('/', '/sitemap', '/privacy'):
        page.goto(site+path)
        if path == "/privacy":
            address = "privacy@universalenterprisesolutions.com"
            link = page.locator("main a[href^=mailto]")
            assert link.inner_text(timeout=3000) == address
            assert link.get_attribute("href") == "mailto:" + address
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.locator('#ues-manage').click(timeout=3000)
        assert page.locator('#ues-options').is_visible()
        assert not page.get_by_text('Accept', exact=True).is_visible()
        page.keyboard.press('Escape')
        assert not page.locator('#ues-options').is_visible()
    def simulate():
        page.evaluate("""async () => {
          document.querySelector('#ues-manage').parentElement.remove();
          window.events = [];
          (await import('/preferences.js')).preferences({
            start:()=>events.push('start'), stop:()=>events.push('stop')
          });
        }""")
    simulate()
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
    browser.close()
    print('Offline privacy controls passed')
