"""Run with Python Playwright and system Chromium."""
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page()
    page.set_default_timeout(4000)
    page.set_content(Path(__file__).with_name('insights.html').read_text())
    for width, button in [(1280, 'desktop'), (375, 'mobile')]:
        page.set_viewport_size({'width': width, 'height': 800})
        page.click('#' + button)
        assert page.locator("#fields input, #fields textarea").evaluate_all("els => els.length === 9 && els.every(e => getComputedStyle(e).backgroundColor === 'rgb(255, 255, 255)')")
        for frame in page.frames:
            assert frame.evaluate('document.documentElement.scrollWidth <= innerWidth')
    headline = page.get_by_label('Headline')
    text = '<img src=x> & decision'
    subjects = set()
    for number in range(1, 13):
        month = f'2027-{number:02d}'
        page.fill('#month', month)
        page.click('#prepare')
        fields = page.locator('#fields input, #fields textarea').evaluate_all('els => els.map(e => e.value)')
        assert fields[0].startswith(month) and all(fields)
        subjects.add(fields[1])
    assert len(subjects) == 12
    headline.fill(text)
    page.click('#prepare')  # Playwright dismisses the overwrite prompt.
    assert headline.input_value() == text
    page.on('dialog', lambda d: d.accept())
    for button in ('save', 'html', 'plain'):
        with page.expect_download() as event:
            page.click('#' + button)
        assert page.locator("#fields input, #fields textarea").evaluate_all("els => els.length === 9 && els.every(e => getComputedStyle(e).backgroundColor === 'rgb(255, 255, 255)')")
        path = event.value.path()
        content = path.read_text()
        if button == 'save':
            headline.fill('changed')
            page.set_input_files('#file', path)
            page.wait_for_function("document.querySelectorAll('#fields input')[3].value.startsWith('<img')")
            assert headline.input_value() == text
        else:
            assert 'DRAFT · DO NOT SEND' in content
            assert ('&lt;img src=x&gt; &amp; decision' if button == 'html' else text) in content
    browser.close()
    print('Editor checks passed')
