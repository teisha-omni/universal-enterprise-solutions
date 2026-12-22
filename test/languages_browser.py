"""Offline production-origin checks. Run from repository root with Playwright."""
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

site = 'https://universalenterprisesolutions.com'
errors = []


def intercept(route):
    url = urlsplit(route.request.url)
    file = Path('public') / url.path.lstrip('/')
    if url.path.endswith('/'):
        file /= 'index.html'
    if url.hostname == urlsplit(site).hostname and file.is_file():
        route.fulfill(path=file)
    else:
        route.abort()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page(locale='fr-FR', viewport={'width': 320, 'height': 680})
    page.set_default_timeout(2500)
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.route('**/*', intercept)
    page.goto(site + '/')
    assert page.url == site + '/'
    assert page.locator("dialog [hreflang=fr]").count() == 1
    assert page.locator('#suggestion').get_attribute('href') == '/fr/'
    page.locator('#ues-options button').nth(1).click()
    options = page.locator('option').evaluate_all('items=>items.map(x=>x.value)')
    for lang in ['es', 'fr', 'de', 'pt', 'zh', 'ja', 'en']:
        page.locator('#languages summary').click()
        page.locator(f'#languages [lang|="{lang}"]').click()
        path = '/' if lang == 'en' else f'/{lang}/'
        page.wait_for_url(site + path)
        summary = page.locator("#languages summary")
        assert summary.get_attribute("aria-label").startswith(lang.upper() + " ")
        assert page.locator("link[rel=icon]").get_attribute("href") == "/emblem-v1-48.png"
        assert page.locator(".original-emblem").evaluate("img => img.naturalWidth") == 228
        assert page.evaluate("localStorage.getItem('ues.language')") == lang
        assert page.locator('link[rel=canonical]').get_attribute('href') == site + path
        assert page.locator('link[hreflang]').count() == 8
        heading = page.locator("#insights h2").inner_text()
        assert heading and page.get_by_role("region", name=heading, exact=True).get_attribute("id") == "insights"
        assert page.locator('option').evaluate_all('items=>items.map(x=>x.value)') == options
        assert not page.locator('dialog').is_visible()
        for width in [320, 390, 768, 1201, 1440]:
            page.set_viewport_size({'width': width, 'height': 740})
            sw = page.evaluate('document.documentElement.scrollWidth')
            assert sw <= width, (lang, width, sw)
        page.set_viewport_size({'width': 320, 'height': 680})
        page.locator('.menu').click()
        assert page.locator('#navigation').is_visible()
        page.locator('#ues-manage').click()
        assert page.locator('#ues-options button').first.is_visible()
        page.locator('#ues-options button').nth(1).click()
    for lang in ["en", "fr", "de", "es", "pt", "zh", "ja"]:
        small = browser.new_page(locale=lang, viewport={"width": 320, "height": 568})
        small.route("**/*", intercept)
        small.goto(site + ("/" if lang == "en" else f"/{lang}/"))
        dialog = small.locator("dialog[open]")
        sizes = dialog.evaluate("d => [d.scrollHeight,d.clientHeight,d.scrollWidth,d.clientWidth]")
        assert sizes[2] <= sizes[3] and sizes[0] <= sizes[1], (lang, sizes)
        small.close()
    assert not errors, errors
    browser.close()
    print('All language checks passed')
